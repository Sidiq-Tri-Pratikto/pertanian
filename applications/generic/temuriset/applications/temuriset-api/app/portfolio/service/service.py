"""Inventions: drafts that save anything, versions that never change once published."""

from dataclasses import dataclass
from datetime import datetime
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.access.model.models import Capability
from app.access.service.policy import check_context, require
from app.access.service.service import party_names
from app.core import clock
from app.core.errors.base import ConflictError, FieldsInvalidError, NotFoundError
from app.core.locale import locale
from app.documents.service.service import document_version_number, owned_document_version, owned_public_image
from app.identity.model.models import Principal
from app.moderation.service.suspension import is_suspended, require_unsuspended, suspended_listings
from app.platform.service.audit import record_audit
from app.platform.service.outbox import publish
from app.platform.service.versions import check_expected
from app.portfolio.model.schema import (
    CreateInventionRequest,
    DraftRequest,
    InventionResponse,
    InventionSummaryResponse,
    InventionVersionResponse,
    InvestorDigestRequest,
    PublicCardListing,
    PublicClaimResponse,
    PublicFactResponse,
    PublicInventionCard,
    PublicInventionResponse,
    PublicMatchPublication,
    PublicPageRequest,
    PublicPageResponse,
    PublicPhotoResponse,
    PublicProjectFunding,
    PublishResponse,
    VersionedActionRequest,
)
from app.portfolio.repository.sqlalchemy.models import (
    InventionPublicPageRecord,
    InventionRecord,
    InventionVersionRecord,
)
from app.portfolio.repository.sqlalchemy.repository import SqlAlchemyPortfolioRepository
from app.portfolio.service.review_hook import PassThroughGate, PublicationGate
from app.portfolio.service.validation import PublicationInvalidError, publication_errors

_ARCHIVED = "Inovasi ini sudah diarsipkan. Riwayatnya tetap dapat dibaca, tetapi tidak dapat diubah atau dikirim."
_NO_DRAFT = "Tidak ada draf untuk diterbitkan. Ubah inovasi terlebih dahulu lalu terbitkan."


_ALT_REQUIRED = {
    "id": "Tulis apa yang terlihat di foto, untuk pembaca layar dan saat foto tidak dimuat.",
    "en": "Describe what the photo shows, for screen readers and when the photo does not load.",
}


class PortfolioService:
    """Inventions of the acting party."""

    def __init__(self, session: AsyncSession, gate: PublicationGate | None = None) -> None:
        """Bind to the request.

        Args:
            session (AsyncSession): The request's session.
            gate (PublicationGate | None, optional): Organization review. Defaults to publishing at once.
        """
        self.session = session
        self.gate = gate or PassThroughGate()
        self.repository = SqlAlchemyPortfolioRepository(session)

    async def create(self, principal: Principal, request: CreateInventionRequest) -> InventionResponse:
        """Start an invention with an empty draft.

        Args:
            principal (Principal): Who is signed in.
            request (CreateInventionRequest): Acting party.

        Returns:
            InventionResponse: The new invention.
        """
        check_context(principal, request.acting_party_id)
        require(principal, Capability.EDIT_PORTFOLIO, principal.active_party_id)
        invention = await self.repository.add_invention(principal.active_party_id)
        return await self._view(invention)

    async def list_mine(self, principal: Principal) -> list[InventionSummaryResponse]:
        """List the active party's inventions, drafts and archived ones included.

        Args:
            principal (Principal): Who is signed in.

        Returns:
            list[InventionSummaryResponse]: Inventions.
        """
        result = []
        for invention in await self.repository.of_party(principal.active_party_id):
            draft = await self.repository.version(invention.draft_version_id)
            published = await self.repository.version(invention.published_version_id)
            shown = draft or published
            result.append(
                InventionSummaryResponse(
                    id=invention.id,
                    status=invention.status,
                    title=shown.title if shown else "",
                    version=invention.version,
                    has_draft=draft is not None,
                    published_number=published.number if published else None,
                )
            )
        return result

    async def _owned(self, principal: Principal, invention_id: UUID, *, lock: bool = False) -> InventionRecord:
        invention = await self.repository.find(invention_id, lock=lock)
        if invention is None or invention.managing_party_id != principal.active_party_id:
            raise NotFoundError()
        return invention

    async def _view(self, invention: InventionRecord, operation_id: UUID | None = None) -> InventionResponse:
        return InventionResponse(
            id=invention.id,
            managing_party_id=invention.managing_party_id,
            status=invention.status,
            version=invention.version,
            draft=await self.repository.version(invention.draft_version_id),
            published=await self.repository.version(invention.published_version_id),
            history=await self.repository.numbers(invention.id),
            investor_digest=invention.investor_digest,
            public_page=await self._public_page(invention),
            operation_id=operation_id,
        )

    async def _public_page(self, invention: InventionRecord) -> PublicPageResponse:
        page = await _page_record(self.session, invention.id)
        choices = await self.repository.funding_choices(invention)
        if page is None:
            return PublicPageResponse(funding_choices=choices)
        photo = None
        if page.photo_version_id is not None:
            found = await document_version_number(self.session, page.photo_version_id)
            if found is not None:
                photo = PublicPhotoResponse(
                    document_id=found[0],
                    version=found[1],
                    alt=page.photo_alt or "",
                    width=page.photo_width or 0,
                    height=page.photo_height or 0,
                    orientation=page.photo_orientation or 1,
                )
        selected = next((item.budget_id for item in choices if item.budget_id == page.funding_budget_id), None)
        return PublicPageResponse(
            enabled=page.enabled,
            field_test=page.field_test,
            show_pitching_activity=page.show_pitching_activity,
            funding_choices=choices,
            funding_budget_id=selected,
            show_funding_on_public_pages=bool(page.enabled and selected and page.show_funding_on_public_pages),
            creator_name=page.creator_name,
            institution_name=page.institution_name,
            photo=photo,
            content_locale=page.content_locale,  # type: ignore[arg-type]
        )

    async def set_public_page(
        self, principal: Principal, invention_id: UUID, request: PublicPageRequest
    ) -> InventionResponse:
        """Publish or withdraw the public invention page and its additions (051).

        Independent of investor alerts: switching this on never puts the invention into investor emails. The photo
        must be one of the managing party's own files that passed the upload check; its metadata never reaches the
        page, and its size is read now so the page can reserve the space.

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The invention.
            request (PublicPageRequest): Acting party, ``expected_version``, the switch and the additions.

        Returns:
            InventionResponse: The invention.

        Raises:
            FieldsInvalidError: A photo without a description.
            FileNotAvailableError: The photo is not the party's own available file.
            FileTypeUnsupportedError: The photo is not a readable JPEG, PNG or WebP.
        """
        check_context(principal, request.acting_party_id)
        invention = await self._owned(principal, invention_id, lock=True)
        require(principal, Capability.EDIT_PORTFOLIO, invention.managing_party_id)
        check_expected(invention.version, request.expected_version)
        alt = (request.photo_alt or "").strip()
        if request.photo is not None and not alt:
            raise FieldsInvalidError(
                [{"loc": ["body", "photo_alt"], "msg": _ALT_REQUIRED[locale()], "type": "photo_alt"}]
            )
        page = await _page_record(self.session, invention.id)
        if page is None:
            page = InventionPublicPageRecord(invention_id=invention.id, enabled=False, content_locale="id")
            self.session.add(page)
        if not request.enabled or "show_pitching_activity" in request.model_fields_set:
            page.show_pitching_activity = request.enabled and request.show_pitching_activity
        previous_budget = page.funding_budget_id
        if not request.enabled:
            page.funding_budget_id = None
        elif "funding_budget_id" in request.model_fields_set:
            if request.funding_budget_id is not None:
                choices = await self.repository.funding_choices(invention)
                if all(item.budget_id != request.funding_budget_id for item in choices):
                    raise NotFoundError()
            page.funding_budget_id = request.funding_budget_id
        if not page.funding_budget_id:
            page.show_funding_on_public_pages = False
        elif previous_budget != page.funding_budget_id or "show_funding_on_public_pages" in request.model_fields_set:
            page.show_funding_on_public_pages = request.show_funding_on_public_pages
        if request.photo is None:
            page.photo_version_id = None
            page.photo_width = page.photo_height = page.photo_orientation = None
        else:
            version_id, image = await owned_public_image(
                self.session, invention.managing_party_id, request.photo.document_id, request.photo.version
            )
            page.photo_version_id = version_id
            page.photo_width, page.photo_height = image.width, image.height
            page.photo_orientation = image.orientation
        if request.enabled and not page.enabled:
            page.enabled_at = clock.now()
        page.enabled = request.enabled
        page.field_test = (request.field_test or "").strip() or None
        if not request.enabled or "creator_name" in request.model_fields_set:
            page.creator_name = (request.creator_name or None) if request.enabled else None
        if not request.enabled or "institution_name" in request.model_fields_set:
            page.institution_name = (request.institution_name or None) if request.enabled else None
        page.photo_alt = alt or None
        page.content_locale = request.content_locale
        invention.version += 1
        await self.session.flush()
        await record_audit(
            self.session,
            action="invention.public_page",
            subject_type="invention",
            subject_id=str(invention.id),
            actor_account_id=principal.account_id,
            actor_party_id=principal.active_party_id,
        )
        return await self._view(invention)

    async def set_investor_digest(
        self, principal: Principal, invention_id: UUID, request: InvestorDigestRequest
    ) -> InventionResponse:
        """Switch inclusion in investor alerts and digests; publishing alone never includes an invention (046).

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The invention.
            request (InvestorDigestRequest): Acting party, ``expected_version`` and the switch.

        Returns:
            InventionResponse: The invention.
        """
        check_context(principal, request.acting_party_id)
        invention = await self._owned(principal, invention_id, lock=True)
        require(principal, Capability.EDIT_PORTFOLIO, invention.managing_party_id)
        check_expected(invention.version, request.expected_version)
        changed = invention.investor_digest != request.enabled
        invention.investor_digest = request.enabled
        if changed and request.enabled:
            invention.investor_digest_at = clock.now()
        invention.version += 1
        await self.session.flush()
        if changed and request.enabled and invention.published_version_id is not None:
            await publish(
                self.session,
                "invention.digest_enabled",
                {"invention_id": str(invention.id), "version_id": str(invention.published_version_id)},
            )
        await record_audit(
            self.session,
            action="invention.investor_digest",
            subject_type="invention",
            subject_id=str(invention.id),
            actor_account_id=principal.account_id,
            actor_party_id=principal.active_party_id,
        )
        return await self._view(invention)

    async def owner_view(self, principal: Principal, invention_id: UUID) -> InventionResponse:
        """Read an invention as its managing party.

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The invention.

        Returns:
            InventionResponse: Draft, published version and history.

        Raises:
            NotFoundError: When the active party does not manage it.
        """
        return await self._view(await self._owned(principal, invention_id))

    async def save_draft(
        self, principal: Principal, invention_id: UUID, request: DraftRequest, operation_id: UUID | None = None
    ) -> InventionResponse:
        """Save the whole draft. Nothing here enforces publication rules.

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The invention.
            request (DraftRequest): Content and ``expected_version``.
            operation_id (UUID | None, optional): For the response. Defaults to None.

        Returns:
            InventionResponse: The invention with its saved draft.

        Raises:
            StaleContextError: When the tab acts as another party.
            NotFoundError: When the active party does not manage it.
            ForbiddenError: Without ``edit_portfolio``.
            ConflictError: When it is archived.
            StaleVersionError: When it changed since the client read it.
        """
        check_context(principal, request.acting_party_id)
        invention = await self._owned(principal, invention_id, lock=True)
        require(principal, Capability.EDIT_PORTFOLIO, invention.managing_party_id)
        await require_unsuspended(self.session, "INVENTION", invention_id)
        if invention.status == "ARCHIVED":
            raise ConflictError(_ARCHIVED)
        check_expected(invention.version, request.expected_version)
        readiness_provided = "readiness" in request.model_fields_set
        evidence_version_id: UUID | None = None
        if readiness_provided and request.readiness is not None and request.readiness.evidence is not None:
            evidence_version_id = await owned_document_version(
                self.session,
                invention.managing_party_id,
                request.readiness.evidence.document_id,
                request.readiness.evidence.version,
            )
        started_successor = invention.draft_version_id is None
        content = request.model_dump(exclude={"acting_party_id", "expected_version", "facts", "claims", "readiness"})
        await self.repository.write_draft(
            invention,
            content,
            [fact.model_dump() for fact in request.facts],
            [claim.model_dump() for claim in request.claims],
        )
        assert invention.draft_version_id is not None  # noqa: S101 - write_draft ensures a draft exists
        if readiness_provided:
            if request.readiness is None:
                await self.repository.set_readiness(invention.draft_version_id, None)
            else:
                await self.repository.set_readiness(
                    invention.draft_version_id,
                    request.readiness.tkt_level,
                    request.readiness.note,
                    evidence_version_id,
                )
        elif started_successor and invention.published_version_id is not None:
            await self.repository.copy_readiness(invention.published_version_id, invention.draft_version_id)
        invention.version += 1
        await self.session.flush()
        return await self._view(invention, operation_id)

    async def publish(
        self, principal: Principal, invention_id: UUID, request: VersionedActionRequest
    ) -> PublishResponse:
        """Publish the draft as an immutable version, or send it to review when 033 says so.

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The invention.
            request (VersionedActionRequest): Acting party and ``expected_version``.

        Returns:
            PublishResponse: The published version number and status.

        Raises:
            PublicationInvalidError: When the draft breaks a publication rule; the draft is unchanged.
            ConflictError: When archived or when there is no draft.
        """
        check_context(principal, request.acting_party_id)
        invention = await self._owned(principal, invention_id, lock=True)
        require(principal, Capability.EDIT_PORTFOLIO, invention.managing_party_id)
        await require_unsuspended(self.session, "INVENTION", invention_id)
        if invention.status == "ARCHIVED":
            raise ConflictError(_ARCHIVED)
        check_expected(invention.version, request.expected_version)
        draft = await self.repository.version(invention.draft_version_id)
        if draft is None or invention.draft_version_id is None:
            raise ConflictError(_NO_DRAFT)
        errors = publication_errors(draft)
        if errors:
            raise PublicationInvalidError(errors)
        status = await self.gate.decide(
            invention_id=invention.id, managing_party_id=invention.managing_party_id, number=draft.number
        )
        if status == "PUBLISHED":
            if invention.published_version_id is not None:
                await self.repository.set_version_state(invention.published_version_id, state="superseded")
            await self.repository.set_version_state(
                invention.draft_version_id, state="published", published_at=clock.now()
            )
            invention.published_version_id, invention.draft_version_id = invention.draft_version_id, None
            await publish(
                self.session,
                "invention.published",
                {"invention_id": str(invention.id), "version_id": str(invention.published_version_id)},
            )
        invention.status = status
        invention.version += 1
        await self.session.flush()
        await record_audit(
            self.session,
            action="invention.published" if status == "PUBLISHED" else "invention.review_requested",
            subject_type="invention",
            subject_id=str(invention.id),
            actor_account_id=principal.account_id,
            actor_party_id=principal.active_party_id,
            detail={"number": draft.number},
        )
        return PublishResponse(version=draft.number, status=status)

    async def archive(
        self,
        principal: Principal,
        invention_id: UUID,
        request: VersionedActionRequest,
        operation_id: UUID | None = None,
    ) -> InventionResponse:
        """Archive: gone from discovery and new submissions, history kept for authorized parties (AC09).

        Args:
            principal (Principal): Who is signed in.
            invention_id (UUID): The invention.
            request (VersionedActionRequest): Acting party and ``expected_version``.
            operation_id (UUID | None, optional): For the response. Defaults to None.

        Returns:
            InventionResponse: The archived invention.
        """
        check_context(principal, request.acting_party_id)
        invention = await self._owned(principal, invention_id, lock=True)
        require(principal, Capability.EDIT_PORTFOLIO, invention.managing_party_id)
        check_expected(invention.version, request.expected_version)
        if invention.status != "ARCHIVED":
            invention.status = "ARCHIVED"
            invention.version += 1
            await self.session.flush()
            await publish(self.session, "invention.archived", {"invention_id": str(invention.id)})
            await record_audit(
                self.session,
                action="invention.archived",
                subject_type="invention",
                subject_id=str(invention.id),
                actor_account_id=principal.account_id,
                actor_party_id=principal.active_party_id,
            )
        return await self._view(invention, operation_id)

    async def withdraw_personal_listings(self, party_id: UUID) -> None:
        """Archive current personal inventions while preserving every referenced version."""
        for item in await self.repository.of_party(party_id):
            invention = await self.repository.find(item.id, lock=True)
            if invention is not None and invention.status != "ARCHIVED":
                invention.status = "ARCHIVED"
                invention.version += 1
                await publish(self.session, "invention.archived", {"invention_id": str(invention.id)})

    async def public_match_publications(
        self, invention_ids: list[UUID], *, exclude_party: UUID | None = None
    ) -> list[PublicMatchPublication]:
        """Read the public matching projection for at most one page of requested innovations."""
        return await self.repository.public_match_publications(invention_ids, exclude_party=exclude_party)

    async def recent_public_pages(self, *, monthly: bool = False) -> list[PublicInventionCard]:
        """Read up to three enabled homepage cards, ranked by independent partner activity.

        Returns:
            list[PublicInventionCard]: Cards with only the owner-published summary fields.
        """
        return await self.repository.recent_public_pages(limit=3, monthly=monthly)

    async def search_public_pages(self, term: str, page: int) -> tuple[list[PublicCardListing], bool]:
        """Browse twelve owner-enabled public inventions per page, optionally filtered by title or byline."""
        return await self.repository.search_public_pages(term.strip(), page, page_size=12)

    async def public_view(self, invention_id: UUID) -> PublicInventionResponse:
        """The published version as anyone may read it; private notes and document links stay out.

        Args:
            invention_id (UUID): The invention.

        Returns:
            PublicInventionResponse: The projection.

        Raises:
            NotFoundError: When unpublished or archived.
        """
        invention = await self.repository.find(invention_id)
        if invention is None or invention.status == "ARCHIVED" or invention.published_version_id is None:
            raise NotFoundError()
        if await is_suspended(self.session, "INVENTION", invention_id):
            raise NotFoundError()
        version = await self.repository.version(invention.published_version_id)
        assert version is not None  # noqa: S101 - the pointer always names a stored version
        names = await party_names(self.session, [invention.managing_party_id])
        return PublicInventionResponse(
            id=invention.id,
            managing_party_id=invention.managing_party_id,
            managing_party_name=names.get(invention.managing_party_id, ""),
            number=version.number,
            title=version.title,
            summary=version.summary,
            problem=version.problem,
            solution=version.solution,
            intended_users=version.intended_users,
            sector=version.sector,
            stage=version.stage,
            keywords=version.keywords,
            facts=[PublicFactResponse.model_validate(fact.model_dump()) for fact in version.facts],
            claims=[PublicClaimResponse.model_validate(claim.model_dump()) for claim in version.claims],
            published_at=version.published_at,
            readiness=(
                version.readiness.model_copy(update={"evidence": None}) if version.readiness is not None else None
            ),
        )


async def version_view(session: AsyncSession, version_id: UUID) -> InventionVersionResponse:
    """Read one invention version with its fact keys, document links and claims, for matching (019).

    Callers must have authorized the version first: it includes what only its owner may read.

    Args:
        session (AsyncSession): The request's session.
        version_id (UUID): The version.

    Returns:
        InventionVersionResponse: The version.
    """
    version = await SqlAlchemyPortfolioRepository(session).version(version_id)
    assert version is not None  # noqa: S101 - references are foreign keys
    return version


async def submittable_version(session: AsyncSession, invention_id: UUID) -> UUID:
    """Return the version a new need or submission may reference: the published one of an active invention.

    Args:
        session (AsyncSession): The request's session.
        invention_id (UUID): The invention.

    Returns:
        UUID: The published version.

    Raises:
        ConflictError: When archived or never published (AC09).
    """
    invention = await SqlAlchemyPortfolioRepository(session).find(invention_id, lock=True)
    if invention is None:
        raise NotFoundError()
    await require_unsuspended(session, "INVENTION", invention_id)
    if invention.status == "ARCHIVED" or invention.published_version_id is None:
        raise ConflictError(_ARCHIVED if invention.status == "ARCHIVED" else _NO_DRAFT)
    return invention.published_version_id


class InventionReference:
    """What a need or raise shows about the invention version it references."""

    def __init__(self, number: int, title: str, invention_id: UUID) -> None:
        """Hold the reference.

        Args:
            number (int): Version number.
            title (str): Version title.
            invention_id (UUID): The invention.
        """
        self.number = number
        self.title = title
        self.invention_id = invention_id


async def invention_reference(session: AsyncSession, version_id: UUID) -> InventionReference:
    """Read the number and title of an invention version.

    Args:
        session (AsyncSession): The request's session.
        version_id (UUID): The version.

    Returns:
        InventionReference: Number and title.
    """
    from app.portfolio.repository.sqlalchemy.models import InventionVersionRecord

    record = await session.get(InventionVersionRecord, version_id)
    assert record is not None  # noqa: S101 - references are foreign keys
    return InventionReference(record.number, record.title, record.invention_id)


async def owned_submittable_version(session: AsyncSession, invention_id: UUID, party_id: UUID) -> UUID:
    """Return the published version of an active invention the party manages.

    Args:
        session (AsyncSession): The request's session.
        invention_id (UUID): The invention.
        party_id (UUID): The acting party.

    Returns:
        UUID: The published version.

    Raises:
        NotFoundError: For another party's invention.
        ConflictError: When archived or never published.
    """
    invention = await SqlAlchemyPortfolioRepository(session).find(invention_id)
    if invention is None or invention.managing_party_id != party_id:
        raise NotFoundError()
    return await submittable_version(session, invention_id)


async def lock_moderation_target(session: AsyncSession, invention_id: UUID) -> None:
    """Serialize a suspension decision with a change to the same invention."""
    if await SqlAlchemyPortfolioRepository(session).find(invention_id, lock=True) is None:
        raise NotFoundError()


async def published_titles(session: AsyncSession, party_ids: set[UUID]) -> list[tuple[UUID, UUID, str]]:
    """Read live publication summaries for the public profile.

    Args:
        session (AsyncSession): The request's database session.
        party_ids (set[UUID]): Invention managers visible in the profile.

    Returns:
        list[tuple[UUID, UUID, str]]: Manager, invention and current public title.
    """
    titles = await SqlAlchemyPortfolioRepository(session).published_titles(party_ids)
    suspended = await suspended_listings(session, "INVENTION", [invention_id for _, invention_id, _ in titles])
    return [(owner, invention_id, title) for owner, invention_id, title in titles if invention_id not in suspended]


async def published_profile_inventions(session: AsyncSession, party_ids: set[UUID]) -> list[dict[str, Any]]:
    """Read non-suspended published invention summaries for public innovator profiles."""
    rows = await SqlAlchemyPortfolioRepository(session).published_profile_rows(party_ids)
    suspended = await suspended_listings(session, "INVENTION", [row["id"] for row in rows])
    return [dict(row) for row in rows if row["id"] not in suspended]


async def invention_ids_of(session: AsyncSession, version_ids: list[UUID]) -> list[UUID]:
    """Return the inventions that versions belong to, once each and in order, for relationships (030).

    Args:
        session (AsyncSession): The request's session.
        version_ids (list[UUID]): Versions.

    Returns:
        list[UUID]: Invention ids.
    """
    found: list[UUID] = []
    for version_id in version_ids:
        record = await session.get(InventionVersionRecord, version_id)
        if record is not None and record.invention_id not in found:
            found.append(record.invention_id)
    return found


async def digest_candidates(session: AsyncSession, since: datetime) -> list[UUID]:
    """Published inventions in investor digests that were published or switched on since a time (046).

    Args:
        session (AsyncSession): The worker's session.
        since (datetime): The start of the digest window.

    Returns:
        list[UUID]: Invention ids, newest first; suspension and archiving are checked by ``public_view``.
    """
    newest = func.greatest(InventionVersionRecord.published_at, InventionRecord.investor_digest_at)
    query = (
        select(InventionRecord.id)
        .join(InventionVersionRecord, InventionVersionRecord.id == InventionRecord.published_version_id)
        .where(InventionRecord.investor_digest, InventionRecord.status == "PUBLISHED", newest >= since)
        .order_by(newest.desc())
    )
    return list(await session.scalars(query))


async def _page_record(session: AsyncSession, invention_id: UUID) -> InventionPublicPageRecord | None:
    return await session.scalar(
        select(InventionPublicPageRecord).where(InventionPublicPageRecord.invention_id == invention_id)
    )


@dataclass(frozen=True)
class PublicPageSettings:
    """The switches and additions the signed-out summary reads (051).

    Attributes:
        investor_digest (bool): Included in investor alerts and digests (046).
        public_page (bool): The public invention page is on.
        creator_name (str | None): The person or team the owner credits publicly.
        institution_name (str | None): The institution the owner credits publicly.
        funding (PublicProjectFunding | None): The selected current budget, when requested for the detail page.
        public_field_test (str | None): Field-test summary.
        public_photo_version_id (UUID | None): The published photo's document version.
        public_photo_alt (str | None): What the photo shows.
        public_photo_width (int | None): Width in pixels.
        public_photo_height (int | None): Height in pixels.
        public_photo_orientation (int | None): EXIF orientation the page applies.
        public_content_locale (str): Language the inventor wrote in, ``id`` or ``en``.
    """

    investor_digest: bool
    public_page: bool = False
    creator_name: str | None = None
    institution_name: str | None = None
    funding: PublicProjectFunding | None = None
    public_field_test: str | None = None
    public_photo_version_id: UUID | None = None
    public_photo_alt: str | None = None
    public_photo_width: int | None = None
    public_photo_height: int | None = None
    public_photo_orientation: int | None = None
    public_content_locale: str = "id"


async def public_page_settings(
    session: AsyncSession, invention_id: UUID, *, include_funding: bool = False
) -> PublicPageSettings | None:
    """The invention's public-page and investor-alert switches, for the signed-out summary (051).

    Args:
        session (AsyncSession): The request's session.
        invention_id (UUID): The invention.
        include_funding (bool): Read the selected public budget for the detail page.

    Returns:
        PublicPageSettings | None: The settings, or None when the invention is unknown.
    """
    invention = await session.get(InventionRecord, invention_id)
    if invention is None:
        return None
    page = await _page_record(session, invention_id)
    if page is None:
        return PublicPageSettings(investor_digest=invention.investor_digest)
    funding = None
    if include_funding and page.enabled and page.show_funding_on_public_pages and page.funding_budget_id:
        choices = await SqlAlchemyPortfolioRepository(session).funding_choices(
            invention, budget_id=page.funding_budget_id
        )
        if choices:
            funding = PublicProjectFunding(**choices[0].model_dump())
    return PublicPageSettings(
        investor_digest=invention.investor_digest,
        public_page=page.enabled,
        creator_name=page.creator_name if page.enabled else None,
        institution_name=page.institution_name if page.enabled else None,
        funding=funding,
        public_field_test=page.field_test,
        public_photo_version_id=page.photo_version_id,
        public_photo_alt=page.photo_alt,
        public_photo_width=page.photo_width,
        public_photo_height=page.photo_height,
        public_photo_orientation=page.photo_orientation,
        public_content_locale=page.content_locale,
    )


async def investor_digest_enabled(session: AsyncSession, invention_id: UUID) -> bool:
    """Whether the managing party includes the invention in investor alerts and digests (046).

    Args:
        session (AsyncSession): The request's session.
        invention_id (UUID): The invention.

    Returns:
        bool: The switch.
    """
    record = await session.get(InventionRecord, invention_id)
    return bool(record and record.investor_digest)
