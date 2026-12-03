"""Sign-in with emailed codes, sign-out, and the signed-in account."""

from fastapi import APIRouter, Request, Response, status

from app.core.database import SessionDep
from app.core.security import SESSION_COOKIE, PrincipalDep
from app.core.settings import get_settings
from app.identity.model.schema import (
    CodeRequest,
    CodeSentResponse,
    MeResponse,
    PasswordLoginRequest,
    UpdateMeRequest,
    VerifyRequest,
)
from app.identity.service.codes import new_token
from app.identity.service.service import SESSION_LIFETIME, IdentityService

SIGNUP_COOKIE = "tr_password_signup"
COOKIE_PATH = "/api/v1/auth"

auth_router = APIRouter(prefix="/auth", tags=["auth"])
me_router = APIRouter(prefix="/me", tags=["account"])


def _client_address(request: Request) -> str:
    # ponytail: trusts the first X-Forwarded-For hop, which the web app's proxy sets; a direct caller can spoof it,
    # so the per-email limit is the one that always holds. Pin trusted proxies when deployment (037) fixes them.
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    return forwarded or (request.client.host if request.client else "unknown")


@auth_router.post("/code", status_code=status.HTTP_202_ACCEPTED, summary="Email a sign-in code")
async def request_code(
    body: CodeRequest, request: Request, response: Response, session: SessionDep
) -> CodeSentResponse:
    """Email a six-digit code. The answer is the same whether or not the email has an account.

    Args:
        body (CodeRequest): Email, purpose and, for sign-up, the profile.
        request (Request): The request.
        response (Response): Carries the browser-binding cookie for password sign-ups.
        session (SessionDep): Database session.

    Returns:
        CodeSentResponse: Always ``{"sent": true}``.
    """
    settings = get_settings()
    token = new_token() if body.password is not None else request.cookies.get(SIGNUP_COOKIE)
    await IdentityService(session, settings).request_code(body, _client_address(request), token)
    if body.password is not None and token:
        response.set_cookie(
            SIGNUP_COOKIE,
            token,
            max_age=3600,
            httponly=True,
            secure=settings.cookie_secure,
            samesite="lax",
            path=COOKIE_PATH,
        )
    return CodeSentResponse()


@auth_router.post("/verify", summary="Verify a code and sign in")
async def verify(body: VerifyRequest, request: Request, response: Response, session: SessionDep) -> MeResponse:
    """Check the code, start a session cookie and return the account.

    Args:
        body (VerifyRequest): Email and code.
        request (Request): The request carrying any signup browser-binding cookie.
        response (Response): Carries the session cookie.
        session (SessionDep): Database session.

    Returns:
        MeResponse: The signed-in account.
    """
    settings = get_settings()
    service = IdentityService(session, settings)
    token, principal = await service.verify(body, request.cookies.get(SIGNUP_COOKIE))
    response.delete_cookie(
        SIGNUP_COOKIE, path=COOKIE_PATH, secure=settings.cookie_secure, httponly=True, samesite="lax"
    )
    _set_session(response, token)
    return await service.me(principal)


@auth_router.post("/password", summary="Sign in with an email and password")
async def password_login(
    body: PasswordLoginRequest, request: Request, response: Response, session: SessionDep
) -> MeResponse:
    """Authenticate a verified user with their password and issue a session cookie."""
    service = IdentityService(session, get_settings())
    token, principal = await service.password_login(body, _client_address(request))
    _set_session(response, token)
    return await service.me(principal)


def _set_session(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(SESSION_LIFETIME.total_seconds()),
        httponly=True,
        secure=get_settings().cookie_secure,
        samesite="lax",
        path="/",
    )


@auth_router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT, summary="Sign out")
async def sign_out(principal: PrincipalDep, response: Response, session: SessionDep) -> None:
    """Revoke this session and clear its cookie.

    Args:
        principal (PrincipalDep): Who is signed in.
        response (Response): Clears the cookie.
        session (SessionDep): Database session.
    """
    await IdentityService(session, get_settings()).sign_out(principal)
    response.delete_cookie(SESSION_COOKIE, path="/", httponly=True, samesite="lax")


@me_router.get("", summary="Read the signed-in account")
async def get_me(principal: PrincipalDep, session: SessionDep) -> MeResponse:
    """Return the signed-in account and the party it acts as.

    Args:
        principal (PrincipalDep): Who is signed in.
        session (SessionDep): Database session.

    Returns:
        MeResponse: The account.
    """
    return await IdentityService(session, get_settings()).me(principal)


@me_router.patch("", summary="Change account preferences")
async def update_me(body: UpdateMeRequest, principal: PrincipalDep, session: SessionDep) -> MeResponse:
    """Change profile or notification preferences against ``expected_version``.

    Args:
        body (UpdateMeRequest): Changes.
        principal (PrincipalDep): Who is signed in.
        session (SessionDep): Database session.

    Returns:
        MeResponse: The updated account.
    """
    return await IdentityService(session, get_settings()).update_me(principal, body)
