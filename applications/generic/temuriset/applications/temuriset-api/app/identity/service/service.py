"""Verified email registration, sign-in, server-side sessions and the account."""

import hashlib
import hmac
import math
from datetime import timedelta
from uuid import UUID, uuid4

from sqlalchemy.ext.asyncio import AsyncSession

from app.access.service.service import capabilities_for, create_personal_party, memberships_for, personal_party_id
from app.core import clock
from app.core.errors import codes as error_codes
from app.core.errors.base import AppError, NotFoundError, UnauthenticatedError
from app.core.locale import as_locale, locale
from app.core.settings import Settings
from app.identity.model.models import AccountModel, Principal
from app.identity.model.schema import (
    AccountResponse,
    CodeRequest,
    MembershipResponse,
    MeResponse,
    PasswordLoginRequest,
    UpdateMeRequest,
    VerifyRequest,
)
from app.identity.repository.sqlalchemy.repository import SqlAlchemyIdentityRepository
from app.identity.service.codes import (
    MAX_CODE_ATTEMPTS,
    code_matches,
    hash_code,
    hash_token,
    new_code,
    new_salt,
    new_token,
)
from app.identity.service.mailbox_service import (
    DisabledMailbox,
    LoopbackMailbox,
    MailboxAdapter,
    MailReference,
    MailUnavailableError,
    mailbox_for,
)
from app.identity.service.passwords import hash_password, password_matches
from app.platform.service.versions import StaleVersionError

CODE_LIFETIME = timedelta(minutes=10)
SESSION_LIFETIME = timedelta(days=30)
# Sliding expiry is written at most once an hour per session, not on every request.
SESSION_REFRESH = timedelta(hours=1)
RATE_WINDOW = timedelta(hours=1)

# The code email in the reader's language: the account's for an existing account, the page's for a new address.
_CODE_MAIL = {
    "id": {
        "subject": "Kode verifikasi TemuRiset",
        "body": "Kode verifikasi Anda: {code}\n\nKode berlaku 10 menit. Abaikan email ini bila Anda tidak memintanya.",
        "no_account": (
            "Belum ada akun TemuRiset untuk email ini. Buka halaman Mulai untuk mendaftar.\n\n"
            "Abaikan email ini bila Anda tidak memintanya."
        ),
    },
    "en": {
        "subject": "Your TemuRiset verification code",
        "body": (
            "Your verification code: {code}\n\n"
            "The code is valid for 10 minutes. Ignore this email if you did not ask for it."
        ),
        "no_account": (
            "There is no TemuRiset account for this email yet. Open the Start page to sign up.\n\n"
            "Ignore this email if you did not ask for it."
        ),
    },
}


class CodeInvalidError(AppError):
    """The submitted code does not match."""

    code = error_codes.APP_CODE_INVALID

    def __init__(self, attempts_left: int) -> None:
        """Report how many guesses remain.

        Args:
            attempts_left (int): Remaining guesses for this code.
        """
        super().__init__(public_fields={"attempts_left": attempts_left})


class InvalidCredentialsError(AppError):
    """The combination of email and password cannot start a session."""

    code = error_codes.APP_INVALID_CREDENTIALS


class CodeExpiredError(AppError):
    """No usable code: expired, used up, or never sent."""

    code = error_codes.APP_CODE_EXPIRED


class RateLimitedError(AppError):
    """Too many code requests in the window."""

    code = error_codes.APP_RATE_LIMITED

    def __init__(self, retry_after_seconds: int, *, password: bool = False) -> None:
        """Say when the window frees up.

        Args:
            retry_after_seconds (int): Seconds until another request is allowed.
            password (bool, optional): Use password sign-in throttling copy. Defaults to False.
        """
        message = None
        if password:
            message = (
                "Too many sign-in attempts. Try again later."
                if locale() == "en"
                else "Terlalu banyak percobaan masuk. Coba lagi nanti."
            )
        super().__init__(message)
        self.recovery["retry_after_seconds"] = retry_after_seconds


def hash_address(address: str) -> str:
    """Hash a client address so rate limiting stores no IP.

    Args:
        address (str): Client address.

    Returns:
        str: Hex SHA-256.
    """
    return hashlib.sha256(address.encode()).hexdigest()


class IdentityService:
    """Sign-up, sign-in, sessions and the account."""

    def __init__(self, session: AsyncSession, settings: Settings, mailbox: MailboxAdapter | None = None) -> None:
        """Bind to the request.

        Args:
            session (AsyncSession): The request's session.
            settings (Settings): Settings.
            mailbox (MailboxAdapter | None, optional): Delivery. Defaults to the development mailbox.
        """
        self.session = session
        self.settings = settings
        self.mailbox = mailbox or mailbox_for(settings)
        self.repository = SqlAlchemyIdentityRepository(session)

    async def request_code(self, request: CodeRequest, client_address: str, browser_token: str | None = None) -> None:
        """Send a code. The caller always answers the same way, so existence never leaks.

        Sign-up for an existing email signs in instead. Only the development table records notes for unknown emails.

        Args:
            request (CodeRequest): Email, purpose and, for sign-up, the profile.
            client_address (str): Client address, for the per-address limit.
            browser_token (str | None, optional): Browser-binding token for password sign-ups.

        Raises:
            RateLimitedError: Over five requests per email or 20 per address in an hour.
        """
        if isinstance(self.mailbox, DisabledMailbox):
            raise MailUnavailableError()
        address = hash_address(client_address)
        await self.repository.lock_identity("code-address:" + address)
        await self.repository.lock_identity("code-email:" + request.email)
        await self._enforce_rate_limit(email=request.email, address=address)
        account = await self.repository.find_account_by_email(request.email, lock=True)
        # Demo accounts sign in only from the demo picker and never receive email.
        if account is not None and (account.kind == "demo" or account.status != "active"):
            return
        words = _CODE_MAIL[as_locale(account.locale if account is not None else request.locale)]
        if account is None and request.purpose == "sign_in":
            # Unknown-address requests do not produce a challenge and therefore cannot use its mail rate limit.
            if not isinstance(self.mailbox, LoopbackMailbox):
                await self.mailbox.send(
                    self.session, to_email=request.email, subject=words["subject"], body=words["no_account"]
                )
            return
        if account is None and not request.display_name and not request.resend:
            # Sign-up without a name cannot create an account; the web form always sends one.
            return
        code, salt = new_code(), new_salt()
        profile = (
            None
            if account is not None
            else {
                "display_name": request.display_name,
                "locale": request.locale,
                "time_zone": request.time_zone,
                "persona": request.persona,
            }
        )
        pending_hash = None
        binding = None
        if request.password is not None:
            if browser_token is None:
                raise CodeExpiredError()
            verifier = await hash_password(request.password)
            if account is None:
                pending_hash, binding = verifier, hash_token(browser_token)
        elif request.resend and request.purpose == "sign_up" and account is None:
            previous = await self.repository.latest_open_code(request.email)
            if previous is None or previous.purpose != "sign_up" or previous.profile is None:
                return
            profile = previous.profile
            if previous.pending_password_hash:
                if not browser_token or not hmac.compare_digest(
                    previous.browser_token_sha256 or "", hash_token(browser_token)
                ):
                    return
                pending_hash, binding = previous.pending_password_hash, previous.browser_token_sha256
        await self.repository.consume_codes(request.email, clock.now())
        expires_at = clock.now() + CODE_LIFETIME
        code_id = await self.repository.add_code(
            email=request.email,
            purpose=request.purpose,
            code_sha256=hash_code(code, salt),
            salt=salt,
            profile=profile,
            pending_password_hash=pending_hash,
            browser_token_sha256=binding,
            requester_address_sha256=address,
            expires_at=expires_at,
        )
        await self.mailbox.send(
            self.session,
            to_email=request.email,
            subject=words["subject"],
            body=words["body"].format(code=code),
            reference=MailReference("code", code_id, expires_at),
        )

    async def _enforce_rate_limit(self, *, email: str, address: str) -> None:
        since = clock.now() - RATE_WINDOW
        limits = (
            ({"email": email, "address_sha256": None}, self.settings.code_requests_per_email_per_hour),
            ({"email": None, "address_sha256": address}, self.settings.code_requests_per_address_per_hour),
        )
        for scope, limit in limits:
            if await self.repository.count_codes(since=since, **scope) >= limit:
                oldest = await self.repository.oldest_code_time(since=since, **scope)
                wait = (oldest + RATE_WINDOW - clock.now()).total_seconds()
                raise RateLimitedError(max(1, math.ceil(wait)))

    async def password_login(self, request: PasswordLoginRequest, client_address: str) -> tuple[str, Principal]:
        """Verify a password only for an active, verified user and start a regular session."""
        email_key, address_key = hash_address(request.email), hash_address(client_address)
        window = timedelta(minutes=15)
        if await self.repository.password_limit(email_key, address_key, clock.now() - window):
            raise RateLimitedError(int(window.total_seconds()), password=True)
        account = await self.repository.find_account_by_email(request.email, lock=True)
        eligible = (
            account is not None
            and account.status == "active"
            and account.kind == "user"
            and account.email_verified_at is not None
        )
        stored = account.password_hash if eligible and account is not None else None
        if not await password_matches(request.password, stored) or account is None:
            await self.repository.record_password_failure(email_key, address_key)
            await self.session.commit()
            raise InvalidCredentialsError()
        return await self._personal_session(account.id, await personal_party_id(self.session, account.id))

    async def verify(self, request: VerifyRequest, browser_token: str | None = None) -> tuple[str, Principal]:
        """Check a code and start a session; a first sign-up creates the account and its personal party.

        Args:
            request (VerifyRequest): Email and code.
            browser_token (str | None, optional): Browser-binding token from the initiating browser.

        Returns:
            tuple[str, Principal]: The session token for the cookie, and who is now signed in.

        Raises:
            CodeExpiredError: No open code, expired, or five wrong guesses already.
            CodeInvalidError: Wrong code; the guess is counted.
        """
        await self.repository.lock_identity("code-email:" + request.email)
        account = await self.repository.find_account_by_email(request.email, lock=True)
        if account is not None and account.status != "active":
            raise CodeExpiredError()
        record = await self.repository.latest_open_code(request.email)
        now = clock.now()
        if record is None or record.expires_at <= now or record.attempts >= MAX_CODE_ATTEMPTS:
            raise CodeExpiredError()
        if record.browser_token_sha256 and (
            not browser_token or not hmac.compare_digest(record.browser_token_sha256, hash_token(browser_token))
        ):
            raise CodeExpiredError()
        if not code_matches(request.code, record.salt, record.code_sha256):
            await self.repository.count_attempt(record.id)
            # The guess must count even though this request fails, or the limit could be retried away.
            await self.session.commit()
            raise CodeInvalidError(attempts_left=MAX_CODE_ATTEMPTS - record.attempts - 1)
        await self.repository.consume_codes(request.email, now)
        if account is None:
            if record.profile is None:
                raise CodeExpiredError()
            account = await self.repository.create_account(
                email=request.email, email_verified_at=now, password_hash=record.pending_password_hash, **record.profile
            )
            party_id = await create_personal_party(
                self.session, account_id=account.id, display_name=account.display_name
            )
        else:
            party_id = await personal_party_id(self.session, account.id)
        return await self._personal_session(account.id, party_id)

    async def _personal_session(self, account_id: UUID, party_id: UUID) -> tuple[str, Principal]:
        token = new_token()
        session_id = await self._start_session(account_id, token, party_id)
        return token, Principal(
            account_id=account_id,
            session_id=session_id,
            personal_party_id=party_id,
            active_party_id=party_id,
            capabilities=await capabilities_for(self.session, account_id, party_id) or frozenset(),
        )

    async def _start_session(self, account_id: UUID, token: str, party_id: UUID) -> UUID:
        now = clock.now()
        session_id = uuid4()
        await self.repository.add_session(
            id=session_id,
            account_id=account_id,
            token_sha256=hash_token(token),
            active_party_id=party_id,
            expires_at=now + SESSION_LIFETIME,
            last_seen_at=now,
        )
        return session_id

    async def principal_for(self, token: str) -> Principal | None:
        """Resolve a session token, sliding its expiry.

        Args:
            token (str): The cookie value.

        Returns:
            Principal | None: Who is signed in, or None for an unknown, expired or revoked session.
        """
        now = clock.now()
        found = await self.repository.find_live_session(hash_token(token), now)
        if found is None:
            return None
        account = await self.repository.find_account(found.account_id)
        if account is None or account.status != "active":
            return None
        if now - found.last_seen_at >= SESSION_REFRESH:
            await self.repository.update_session(found.id, last_seen_at=now, expires_at=now + SESSION_LIFETIME)
        personal = await personal_party_id(self.session, found.account_id)
        active = found.active_party_id
        capabilities = await capabilities_for(self.session, found.account_id, active)
        if capabilities is None:
            # The membership behind this context ended: fall back to the personal party.
            active = personal
            capabilities = await capabilities_for(self.session, found.account_id, personal)
            await self.repository.update_session(found.id, active_party_id=personal)
        return Principal(
            account_id=found.account_id,
            session_id=found.id,
            personal_party_id=personal,
            active_party_id=active,
            capabilities=capabilities or frozenset(),
        )

    async def set_active_party(self, principal: Principal, party_id: UUID) -> Principal:
        """Act as another party: the personal party or an organization the account belongs to.

        Args:
            principal (Principal): Who is signed in.
            party_id (UUID): The party to act as.

        Returns:
            Principal: The principal in the new context.

        Raises:
            NotFoundError: When the account may not act as that party; nothing about it is revealed (AC05).
        """
        capabilities = await capabilities_for(self.session, principal.account_id, party_id)
        if capabilities is None:
            raise NotFoundError()
        await self.repository.update_session(principal.session_id, active_party_id=party_id)
        return Principal(
            account_id=principal.account_id,
            session_id=principal.session_id,
            personal_party_id=principal.personal_party_id,
            active_party_id=party_id,
            capabilities=capabilities,
        )

    async def sign_out(self, principal: Principal) -> None:
        """Revoke the current session.

        Args:
            principal (Principal): Who is signed in.
        """
        await self.repository.update_session(principal.session_id, revoked_at=clock.now())

    async def lock_account(self, account_id: UUID) -> None:
        """Serialize concurrent requests that are unique to an account."""
        if await self.repository.find_account(account_id, lock=True) is None:
            raise NotFoundError()

    async def lock_active_account(self, account_id: UUID) -> None:
        """Prevent a file write from crossing a concurrent account freeze."""
        account = await self.repository.find_account(account_id, lock=True)
        if account is None or account.status != "active":
            raise UnauthenticatedError()

    async def freeze_for_deletion(self, account_id: UUID, *, remove_sign_in: bool) -> None:
        """Disable sign-in during fulfilment and remove records only when policy permits."""
        account = await self.repository.find_account(account_id, lock=True)
        if account is None:
            raise NotFoundError()
        await self.repository.update_account(account.id, account.version, status="suspended")
        if remove_sign_in:
            await self.repository.remove_sign_in_records(account.id, account.email)

    async def anonymize_for_deletion(self, account_id: UUID) -> str:
        """Remove profile identifiers and return the previous address for one outcome message."""
        account = await self.repository.find_account(account_id, lock=True)
        if account is None:
            raise NotFoundError()
        await self.repository.update_account(
            account.id,
            account.version,
            email=f"deleted-{account.id}@invalid.invalid",
            display_name="Akun dihapus",
            email_verified_at=None,
            password_hash=None,
            locale="id",
            time_zone="Asia/Jakarta",
        )
        return account.email

    async def deletion_address(self, account_id: UUID) -> str:
        """Resolve the destination for a retention-held account's outcome."""
        account = await self.repository.find_account(account_id)
        if account is None:
            raise NotFoundError()
        return account.email

    async def me(self, principal: Principal) -> MeResponse:
        """Describe the signed-in account.

        Args:
            principal (Principal): Who is signed in.

        Returns:
            MeResponse: Account, parties and capabilities.
        """
        account = await self.repository.find_account(principal.account_id)
        assert account is not None  # noqa: S101 - a live session keeps its account (ON DELETE CASCADE)
        return _me(account, principal, await memberships_for(self.session, principal.account_id))

    async def update_me(self, principal: Principal, request: UpdateMeRequest) -> MeResponse:
        """Change account preferences against the version the client saw.

        Args:
            principal (Principal): Who is signed in.
            request (UpdateMeRequest): Changes and ``expected_version``.

        Returns:
            MeResponse: The updated account.

        Raises:
            StaleVersionError: When the account changed since the client read it.
        """
        changes = request.model_dump(exclude_none=True, exclude={"expected_version"})
        account = await self.repository.update_account(principal.account_id, request.expected_version, **changes)
        if account is None:
            current = await self.repository.find_account(principal.account_id)
            raise StaleVersionError(current.version if current else 0)
        return _me(account, principal, await memberships_for(self.session, principal.account_id))


def _me(account: AccountModel, principal: Principal, organizations: list[MembershipResponse]) -> MeResponse:
    return MeResponse(
        account=AccountResponse(
            id=account.id,
            display_name=account.display_name,
            email=account.email,
            email_verified=account.email_verified_at is not None,
            locale=account.locale,
            time_zone=account.time_zone,
            persona=account.persona,
            kind=account.kind,
            email_notifications=account.email_notifications,
            version=account.version,
        ),
        personal_party_id=principal.personal_party_id,
        active_party_id=principal.active_party_id,
        capabilities=sorted(principal.capabilities),
        organizations=organizations,
    )


async def create_demo_account(
    session: AsyncSession, *, email: str, display_name: str, persona: str, time_zone: str
) -> tuple[UUID, UUID]:
    """Create a labelled demo account with its personal party (spec 021). It never receives email.

    Args:
        session (AsyncSession): The caller's session.
        email (str): A reserved address that cannot receive mail, such as ``rani@demo.invalid``.
        display_name (str): Name.
        persona (str): ``inovator`` or ``mitra``.
        time_zone (str): IANA zone.

    Returns:
        tuple[UUID, UUID]: The account and its personal party.
    """
    account = await SqlAlchemyIdentityRepository(session).create_account(
        email=email,
        email_verified_at=clock.now(),
        display_name=display_name,
        locale="id",
        time_zone=time_zone,
        persona=persona,
        kind="demo",
    )
    party_id = await create_personal_party(session, account_id=account.id, display_name=display_name)
    return account.id, party_id


async def start_demo_session(session: AsyncSession, settings: Settings, email: str) -> tuple[str, Principal]:
    """Sign in to a demo account from the demo picker; only accounts of kind ``demo`` qualify.

    Args:
        session (AsyncSession): The request's session.
        settings (Settings): Settings.
        email (str): The demo account's address.

    Returns:
        tuple[str, Principal]: The session token and who is now signed in.

    Raises:
        NotFoundError: When no demo account has that address.
    """
    service = IdentityService(session, settings)
    account = await service.repository.find_account_by_email(email)
    if account is None or account.kind != "demo":
        raise NotFoundError()
    party_id = await personal_party_id(session, account.id)
    token = new_token()
    session_id = await service._start_session(account.id, token, party_id)  # noqa: SLF001 - same module
    return token, Principal(
        account_id=account.id,
        session_id=session_id,
        personal_party_id=party_id,
        active_party_id=party_id,
        capabilities=await capabilities_for(session, account.id, party_id) or frozenset(),
    )
