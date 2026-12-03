"""Portfolio data access. Writes join the caller's transaction."""

from typing import Any
from uuid import UUID

from sqlalchemy import RowMapping, Select, and_, case, delete, false, func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.sql.selectable import Subquery

from app.discovery.repository.sqlalchemy.repository import verified_invention_save_count
from app.documents.repository.sqlalchemy.models import DocumentVersionRecord
from app.documents.service.service import available_document_version_number
from app.moderation.service.suspension import suspended_listing_ids
from app.needs.repository.sqlalchemy.repository import eligible_project_funding
from app.portfolio.model.schema import (
    ClaimResponse,
    DocumentVersionChoice,
    FactResponse,
    InventionVersionResponse,
    ProjectFundingChoice,
    PublicCardListing,
    PublicInventionCard,
    PublicMatchPublication,
    PublicProjectFunding,
    ReadinessResponse,
    TeaserPhoto,
)
from app.portfolio.repository.sqlalchemy.models import (
    InventionClaimRecord,
    InventionFactRecord,
    InventionPublicPageRecord,
    InventionReadinessRecord,
    InventionRecord,
    InventionVersionRecord,
)
from app.portfolio.repository.sqlalchemy.trending import ranked_partner_saves
from app.scheduling.repository.sqlalchemy.public_activity import pitching_investor_count

_CONTENT = ("title", "summary", "problem", "solution", "intended_users", "sector", "stage", "keywords", "private_notes")


def _public_pages() -> Select:
    """Select the live published version and the fields its owner shares with every visitor."""
    invention, published, page = InventionRecord, InventionVersionRecord, InventionPublicPageRecord
    return (
        select(
            invention.id,
            published.title,
            published.summary,
            published.sector,
            published.published_at,
            invention.managing_party_id,
            invention.published_version_id,
            InventionReadinessRecord.tkt_level,
            page.content_locale,
            page.creator_name,
            page.institution_name,
            page.show_pitching_activity,
            page.photo_version_id,
            page.photo_alt,
            page.photo_width,
            page.photo_height,
            page.photo_orientation,
        )
        .select_from(invention)
        .join(published, published.id == invention.published_version_id)
        .join(page, page.invention_id == invention.id)
        .outerjoin(InventionReadinessRecord, InventionReadinessRecord.version_id == published.id)
        .where(
            page.enabled.is_(True),
            invention.status != "ARCHIVED",
            invention.id.not_in(suspended_listing_ids("INVENTION")),
        )
    )


def _public_card_query(pages: Subquery) -> Select:
    """Attach the selected image and eligible budget after pagination, without altering list membership."""
    options = eligible_project_funding()
    return (
        select(
            pages,
            verified_invention_save_count(pages.c.id).label("saved_count"),
            case(
                (pages.c.show_pitching_activity, pitching_investor_count(pages.c.id, pages.c.managing_party_id)),
                else_=0,
            ).label("pitching_investor_count"),
            options.c.outcome,
            options.c.min,
            options.c.max,
            options.c.currency,
            options.c.basis,
            options.c.period,
            DocumentVersionRecord.id.label("available_photo"),
        )
        .outerjoin(
            options,
            and_(
                options.c.budget_id == pages.c.funding_budget_id,
                options.c.invention_id == pages.c.id,
                options.c.invention_version_id == pages.c.published_version_id,
                options.c.owner_party_id == pages.c.managing_party_id,
            ),
        )
        .outerjoin(
            DocumentVersionRecord,
            and_(
                DocumentVersionRecord.id == pages.c.photo_version_id,
                DocumentVersionRecord.file_state == "AVAILABLE",
            ),
        )
    )


def _selected_photo(row: RowMapping) -> TeaserPhoto | None:
    """Project the current available photo into its revocable public URL."""
    return TeaserPhoto.from_selection(
        row["id"],
        row["available_photo"],
        row["photo_alt"],
        row["photo_width"],
        row["photo_height"],
        row["photo_orientation"],
    )


def _card[T: PublicCardListing](model: type[T], row: RowMapping) -> T:
    return model(
        **row,
        funding=PublicProjectFunding.model_validate(row) if row["currency"] else None,
        photo=_selected_photo(row),
    )


class SqlAlchemyPortfolioRepository:
    """Inventions and versions over one session."""

    def __init__(self, session: AsyncSession) -> None:
        """Bind to a session.

        Args:
            session (AsyncSession): The request's session.
        """
        self.session = session

    async def add_invention(self, managing_party_id: UUID) -> InventionRecord:
        """Insert an invention with an empty draft, version 1.

        Args:
            managing_party_id (UUID): The managing party.

        Returns:
            InventionRecord: The invention.
        """
        invention = InventionRecord(managing_party_id=managing_party_id, status="DRAFT")
        self.session.add(invention)
        await self.session.flush()
        draft = InventionVersionRecord(invention_id=invention.id, number=1, state="draft")
        self.session.add(draft)
        await self.session.flush()
        invention.draft_version_id = draft.id
        await self.session.flush()
        return invention

    async def find(self, invention_id: UUID, *, lock: bool = False) -> InventionRecord | None:
        """Find an invention.

        Args:
            invention_id (UUID): The invention.
            lock (bool, optional): Lock it for this transaction. Defaults to False.

        Returns:
            InventionRecord | None: The invention.
        """
        query = select(InventionRecord).where(InventionRecord.id == invention_id)
        return await self.session.scalar(query.with_for_update() if lock else query)

    async def of_party(self, party_id: UUID) -> list[InventionRecord]:
        """List a party's inventions, newest change first.

        Args:
            party_id (UUID): The managing party.

        Returns:
            list[InventionRecord]: Inventions.
        """
        rows = await self.session.scalars(
            select(InventionRecord)
            .where(InventionRecord.managing_party_id == party_id)
            .order_by(InventionRecord.updated_at.desc())
        )
        return list(rows)

    async def published_titles(self, party_ids: set[UUID]) -> list[tuple[UUID, UUID, str]]:
        """Read the current public titles, independent of the discovery worker.

        Args:
            party_ids (set[UUID]): Parties managing the inventions.

        Returns:
            list[tuple[UUID, UUID, str]]: Manager, invention and title, newest first.
        """
        query = (
            select(InventionRecord.managing_party_id, InventionRecord.id, InventionVersionRecord.title)
            .join(InventionVersionRecord, InventionRecord.published_version_id == InventionVersionRecord.id)
            .where(InventionRecord.managing_party_id.in_(party_ids), InventionRecord.status != "ARCHIVED")
            .order_by(InventionVersionRecord.published_at.desc(), InventionRecord.id)
        )
        rows = (await self.session.execute(query)).all()
        return [(party_id, invention_id, title) for party_id, invention_id, title in rows]

    async def published_profile_rows(self, party_ids: set[UUID]) -> list[RowMapping]:
        """Read current published invention metadata for public profiles, newest first."""
        if not party_ids:
            return []
        query = (
            select(
                InventionRecord.managing_party_id,
                InventionRecord.id,
                InventionVersionRecord.title,
                InventionVersionRecord.summary,
                InventionVersionRecord.sector,
                InventionVersionRecord.stage,
                InventionReadinessRecord.tkt_level,
            )
            .join(InventionVersionRecord, InventionRecord.published_version_id == InventionVersionRecord.id)
            .outerjoin(InventionReadinessRecord, InventionReadinessRecord.version_id == InventionVersionRecord.id)
            .where(InventionRecord.managing_party_id.in_(party_ids), InventionRecord.status != "ARCHIVED")
            .order_by(InventionVersionRecord.published_at.desc().nulls_last(), InventionRecord.id)
        )
        return list((await self.session.execute(query)).mappings().all())

    async def public_cards_by_ids(self, invention_ids: list[UUID]) -> dict[UUID, PublicCardListing]:
        """Read public-page card listings and live activity counts for a specific set of inventions."""
        if not invention_ids:
            return {}
        pages = (
            _public_pages()
            .add_columns(
                case(
                    (
                        InventionPublicPageRecord.show_funding_on_public_pages,
                        InventionPublicPageRecord.funding_budget_id,
                    )
                ).label("funding_budget_id")
            )
            .where(InventionRecord.id.in_(invention_ids))
            .subquery()
        )
        rows = (await self.session.execute(_public_card_query(pages))).mappings()
        return {row["id"]: _card(PublicCardListing, row) for row in rows}

    async def funding_choices(
        self, invention: InventionRecord, *, budget_id: UUID | None = None
    ) -> list[ProjectFundingChoice]:
        """Version-specific amounts an owner can deliberately publish for this invention."""
        if invention.published_version_id is None:
            return []
        options = eligible_project_funding()
        query = (
            select(options)
            .where(
                options.c.invention_id == invention.id,
                options.c.invention_version_id == invention.published_version_id,
                options.c.owner_party_id == invention.managing_party_id,
            )
            .order_by(options.c.outcome, options.c.budget_id)
        )
        if budget_id is not None:
            query = query.where(options.c.budget_id == budget_id)
        rows = (await self.session.execute(query)).mappings()
        return [ProjectFundingChoice.model_validate(row) for row in rows]

    async def public_match_publications(
        self, invention_ids: list[UUID], *, exclude_party: UUID | None = None
    ) -> list[PublicMatchPublication]:
        """Read only scoreable fields from the listed innovations that are still publicly visible."""
        version, claim = InventionVersionRecord, InventionClaimRecord
        authority = (
            select(func.array_agg(claim.status))
            .where(claim.version_id == version.id, claim.kind == "authority")
            .correlate(version)
            .scalar_subquery()
        )
        query = (
            _public_pages()
            .with_only_columns(
                InventionRecord.id,
                InventionRecord.managing_party_id,
                version.number,
                version.title,
                version.summary,
                version.problem,
                version.solution,
                version.stage,
                version.sector,
                version.keywords,
                InventionReadinessRecord.tkt_level,
                authority.label("authority_statuses"),
            )
            .where(InventionRecord.id.in_(invention_ids))
        )
        if exclude_party is not None:
            query = query.where(InventionRecord.managing_party_id != exclude_party)
        rows = (await self.session.execute(query)).mappings()
        return [PublicMatchPublication.model_validate(row) for row in rows]

    async def recent_public_pages(self, limit: int, *, monthly: bool = False) -> list[PublicInventionCard]:
        """Read the monthly leaders, or the legacy list of trends and recent publications.

        Args:
            limit (int): Maximum number of cards.
            monthly (bool): Rank only innovations with eligible saves this calendar month in Jakarta.

        Returns:
            list[PublicInventionCard]: Cards for the current published versions.
        """
        activity = ranked_partner_saves(monthly=monthly)
        trend_label = false() if monthly else activity.c.subject_id.is_not(None)
        recent = (
            _public_pages()
            .add_columns(
                activity.c.partner_count,
                trend_label.label("is_trending"),
                InventionPublicPageRecord.funding_budget_id,
            )
            .join(activity, activity.c.subject_id == InventionRecord.id, isouter=not monthly)
            .order_by(
                activity.c.partner_count.desc().nulls_last(),
                InventionVersionRecord.published_at.desc().nulls_last(),
                InventionRecord.id,
            )
            .limit(limit)
            .subquery()
        )
        query = _public_card_query(recent).order_by(
            recent.c.partner_count.desc().nulls_last(), recent.c.published_at.desc().nulls_last(), recent.c.id
        )
        rows = (await self.session.execute(query)).mappings()
        return [_card(PublicInventionCard, row) for row in rows]

    async def search_public_pages(self, term: str, page: int, page_size: int) -> tuple[list[PublicCardListing], bool]:
        """Find public titles and credited creators, including publications outside the homepage highlights."""
        query = _public_pages().add_columns(
            case(
                (InventionPublicPageRecord.show_funding_on_public_pages, InventionPublicPageRecord.funding_budget_id)
            ).label("funding_budget_id")
        )
        if term:
            # Unicode case mapping must also work in installations initialized with the C locale.
            query = query.where(
                or_(
                    InventionVersionRecord.title.collate("und-x-icu").icontains(term, autoescape=True),
                    InventionPublicPageRecord.creator_name.collate("und-x-icu").icontains(term, autoescape=True),
                )
            )
        pages = (
            query.order_by(InventionVersionRecord.published_at.desc().nulls_last(), InventionRecord.id)
            .offset((page - 1) * page_size)
            .limit(page_size + 1)
            .subquery()
        )
        result = _public_card_query(pages).order_by(pages.c.published_at.desc().nulls_last(), pages.c.id)
        rows = (await self.session.execute(result)).mappings().all()
        return [_card(PublicCardListing, row) for row in rows[:page_size]], len(rows) > page_size

    async def version(self, version_id: UUID | None) -> InventionVersionResponse | None:
        """Read one version with its facts and claims.

        Args:
            version_id (UUID | None): The version.

        Returns:
            InventionVersionResponse | None: The version.
        """
        if version_id is None:
            return None
        record = await self.session.get(InventionVersionRecord, version_id)
        if record is None:
            return None
        facts = await self.session.scalars(
            select(InventionFactRecord)
            .where(InventionFactRecord.version_id == version_id)
            .order_by(InventionFactRecord.position)
        )
        claims = await self.session.scalars(
            select(InventionClaimRecord)
            .where(InventionClaimRecord.version_id == version_id)
            .order_by(InventionClaimRecord.position)
        )
        readiness_row = await self.session.scalar(
            select(InventionReadinessRecord).where(InventionReadinessRecord.version_id == version_id)
        )
        readiness = None
        if readiness_row is not None:
            available = (
                await available_document_version_number(self.session, readiness_row.evidence_version_id)
                if readiness_row.evidence_version_id is not None
                else None
            )
            readiness = ReadinessResponse(
                tkt_level=readiness_row.tkt_level,
                note=readiness_row.note,
                has_evidence=available is not None,
                evidence=(
                    DocumentVersionChoice(document_id=available[0], version=available[1])
                    if available is not None
                    else None
                ),
            )
        return InventionVersionResponse(
            number=record.number,
            state=record.state,
            facts=[FactResponse.model_validate(fact, from_attributes=True) for fact in facts],
            claims=[ClaimResponse.model_validate(claim, from_attributes=True) for claim in claims],
            published_at=record.published_at,
            readiness=readiness,
            **{field: getattr(record, field) for field in _CONTENT},
        )

    async def numbers(self, invention_id: UUID) -> list[int]:
        """List every version number of an invention.

        Args:
            invention_id (UUID): The invention.

        Returns:
            list[int]: Ascending.
        """
        rows = await self.session.scalars(
            select(InventionVersionRecord.number)
            .where(InventionVersionRecord.invention_id == invention_id)
            .order_by(InventionVersionRecord.number)
        )
        return list(rows)

    async def write_draft(
        self, invention: InventionRecord, content: dict[str, Any], facts: list[dict], claims: list[dict]
    ) -> None:
        """Replace the draft's content, starting a successor draft when only a published version exists.

        Args:
            invention (InventionRecord): The locked invention.
            content (dict[str, Any]): Version fields.
            facts (list[dict]): Facts in order.
            claims (list[dict]): Claims in order.
        """
        if invention.draft_version_id is None:
            last = await self.session.scalar(
                select(func.max(InventionVersionRecord.number)).where(
                    InventionVersionRecord.invention_id == invention.id
                )
            )
            draft = InventionVersionRecord(invention_id=invention.id, number=(last or 0) + 1, state="draft", **content)
            self.session.add(draft)
            await self.session.flush()
            invention.draft_version_id = draft.id
        else:
            await self.session.execute(
                update(InventionVersionRecord)
                .where(InventionVersionRecord.id == invention.draft_version_id)
                .values(version=InventionVersionRecord.version + 1, **content)
            )
            await self.session.execute(
                delete(InventionFactRecord).where(InventionFactRecord.version_id == invention.draft_version_id)
            )
            await self.session.execute(
                delete(InventionClaimRecord).where(InventionClaimRecord.version_id == invention.draft_version_id)
            )
        for position, fact in enumerate(facts):
            self.session.add(InventionFactRecord(version_id=invention.draft_version_id, position=position, **fact))
        for position, claim in enumerate(claims):
            self.session.add(InventionClaimRecord(version_id=invention.draft_version_id, position=position, **claim))
        await self.session.flush()

    async def set_version_state(self, version_id: UUID, **values: Any) -> None:
        """Change a version's lifecycle fields (state, publication time). Content never changes after publication.

        Args:
            version_id (UUID): The version.
            **values (Any): Column values.
        """
        await self.session.execute(
            update(InventionVersionRecord).where(InventionVersionRecord.id == version_id).values(**values)
        )

    async def set_readiness(
        self,
        version_id: UUID,
        tkt_level: int | None,
        note: str = "",
        evidence_version_id: UUID | None = None,
    ) -> None:
        """Upsert or clear TKT readiness for one draft version (055).

        Args:
            version_id (UUID): The draft version.
            tkt_level (int | None): Level 1-9, or None to delete any stored readiness.
            note (str, optional): Optional note. Defaults to empty string.
            evidence_version_id (UUID | None, optional): Optional owned evidence document version id.
        """
        existing = await self.session.scalar(
            select(InventionReadinessRecord).where(InventionReadinessRecord.version_id == version_id)
        )
        if tkt_level is None:
            if existing is not None:
                await self.session.delete(existing)
                await self.session.flush()
            return
        if existing is None:
            self.session.add(
                InventionReadinessRecord(
                    version_id=version_id,
                    tkt_level=tkt_level,
                    note=note,
                    evidence_version_id=evidence_version_id,
                )
            )
        else:
            existing.tkt_level = tkt_level
            existing.note = note
            existing.evidence_version_id = evidence_version_id
            existing.version += 1
        await self.session.flush()

    async def copy_readiness(self, from_version_id: UUID, to_version_id: UUID) -> None:
        """Copy TKT readiness from a published version to its new draft successor (055).

        Args:
            from_version_id (UUID): Source version.
            to_version_id (UUID): New draft version.
        """
        existing = await self.session.scalar(
            select(InventionReadinessRecord).where(InventionReadinessRecord.version_id == from_version_id)
        )
        if existing is None:
            return
        await self.set_readiness(
            to_version_id,
            existing.tkt_level,
            existing.note,
            existing.evidence_version_id,
        )
