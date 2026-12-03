"""Public profiles: published biography, structured mini CV, live stats, inventions and consented deals."""

from typing import Any
from uuid import UUID

from pydantic import ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.access.model.models import Capability
from app.access.service.policy import check_context, require
from app.access.service.service import find_party, party_names
from app.core.errors.base import NotFoundError
from app.identity.model.models import Principal
from app.platform.service.audit import record_audit
from app.platform.service.versions import check_expected
from app.portfolio.repository.sqlalchemy.repository import SqlAlchemyPortfolioRepository
from app.portfolio.service.service import published_profile_inventions
from app.relationships.model.schema import (
    ProfileCv,
    ProfileResponse,
    PublicInvention,
    PublicProfileResponse,
    PublicProfileStats,
    PublicRelationship,
    SaveProfileRequest,
)
from app.relationships.repository.sqlalchemy.repository import SqlAlchemyRelationshipRepository
from app.relationships.service.service import RelationshipService

# The role a party holds in a relationship, by type and side; without "type" in public both read "Mitra Kerja Sama".
ROLE = {
    ("PROJECT", "requester"): "Penerima dukungan proyek",
    ("PROJECT", "recipient"): "Mitra proyek",
    ("LICENSE", "requester"): "Pemberi lisensi",
    ("LICENSE", "recipient"): "Pemegang lisensi",
    ("EQUITY", "requester"): "Perusahaan penerima investasi",
    ("EQUITY", "recipient"): "Investor",
}
MANAGER = "Pengelola inovasi"


def _parse_cv(raw: dict[str, Any] | None) -> ProfileCv:
    if not raw:
        return ProfileCv()
    try:
        return ProfileCv.model_validate(raw)
    except ValidationError:
        return ProfileCv()


def _has_cv_content(cv: ProfileCv) -> bool:
    return bool(
        cv.headline
        or cv.location
        or cv.current_role
        or cv.current_organization
        or cv.expertise
        or cv.experience
        or cv.education
        or cv.highlights
    )


class PublicProfileService:
    """The public read, with no cache, and the owner's publication settings."""

    def __init__(self, session: AsyncSession) -> None:
        """Bind to the request.

        Args:
            session (AsyncSession): The request's session.
        """
        self.session = session

    async def read(self, party_id: UUID) -> PublicProfileResponse:
        """Compute a party's public profile from current publication and consent state (FR-001, FR-002).

        A contested relationship is hidden (AC57); an equity relationship over two inventions appears once (AC56).

        Args:
            party_id (UUID): The party.

        Returns:
            PublicProfileResponse: What anyone may see.

        Raises:
            NotFoundError: For an unknown party.
        """
        party = await find_party(self.session, party_id)
        if party is None:
            raise NotFoundError()
        visible = []
        counterpart_ids: set[UUID] = set()
        partnerships = await SqlAlchemyRelationshipRepository(self.session).of_party(party_id)
        relationship_service = RelationshipService(self.session)
        projections = await relationship_service.effective_many(partnerships)
        for partnership in partnerships:
            effective = projections[partnership.id]
            if effective.version is None or not effective.values:
                continue
            side = "requester" if partnership.requester_party_id == party_id else "recipient"
            counterpart = None
            if "name" in effective.fields:
                counterpart = partnership.recipient_party_id if side == "requester" else partnership.requester_party_id
                counterpart_ids.add(counterpart)
            visible.append((partnership, effective, side, counterpart))

        names = await party_names(self.session, list(counterpart_ids))
        public_rows = await published_profile_inventions(self.session, {party_id, *counterpart_ids})
        own_rows = [row for row in public_rows if row["managing_party_id"] == party_id]
        own_ids = [row["id"] for row in own_rows]
        cards = await SqlAlchemyPortfolioRepository(self.session).public_cards_by_ids(own_ids)
        supporters_by_inv = await relationship_service.supporting_investors_by_invention(own_ids)

        inventions: list[PublicInvention] = []
        for row in own_rows:
            inv_id = row["id"]
            card = cards.get(inv_id)
            inventions.append(
                PublicInvention(
                    id=inv_id,
                    title=row["title"],
                    role=MANAGER,
                    summary=row["summary"] or "",
                    sector=row["sector"] or "",
                    stage=row["stage"],
                    tkt_level=row["tkt_level"],
                    creator_name=card.creator_name if card else None,
                    institution_name=card.institution_name if card else None,
                    content_locale=card.content_locale if card else "id",
                    public_page_enabled=card is not None,
                    photo=card.photo if card else None,
                    funding=card.funding if card else None,
                    saved_count=card.saved_count if card else 0,
                    pitching_investor_count=card.pitching_investor_count if card else 0,
                    supporting_investor_count=len(supporters_by_inv.get(inv_id, set())),
                )
            )

        relationships = []
        for partnership, effective, side, counterpart in visible:
            linked = {UUID(item) for item in partnership.invention_ids}
            relationships.append(
                PublicRelationship(
                    id=partnership.id,
                    role=ROLE[(partnership.type, side)] if "type" in effective.fields else "Mitra Kerja Sama",
                    counterpart_party_id=counterpart,
                    counterpart_name=names.get(counterpart) if counterpart else None,
                    fields=effective.values,
                    inventions=[
                        PublicInvention(id=row["id"], title=row["title"], role=MANAGER)
                        for row in public_rows
                        if row["managing_party_id"] in (party_id, counterpart) and row["id"] in linked
                    ],
                )
            )

        distinct_supporters: set[UUID] = set()
        for party_set in supporters_by_inv.values():
            distinct_supporters.update(party_set)
        tkt_levels = [item.tkt_level for item in inventions if item.tkt_level is not None]
        sectors = list(dict.fromkeys(item.sector for item in inventions if item.sector))
        stages = list(dict.fromkeys(item.stage for item in inventions if item.stage is not None))
        stats = PublicProfileStats(
            published_inventions_count=len(inventions),
            in_talk_inventions_count=sum(1 for item in inventions if item.pitching_investor_count > 0),
            active_investor_talks_count=sum(item.pitching_investor_count for item in inventions),
            deal_count=len(relationships),
            supporting_investors_count=len(distinct_supporters),
            total_saved_count=sum(item.saved_count for item in inventions),
            tkt_min=min(tkt_levels) if tkt_levels else None,
            tkt_max=max(tkt_levels) if tkt_levels else None,
            sectors=sectors,
            stages=stages,
        )

        bio = party.bio if party.profile_published and party.bio else None
        parsed_cv = _parse_cv(party.profile_details)
        cv = parsed_cv if party.profile_published and _has_cv_content(parsed_cv) else None
        return PublicProfileResponse(
            party_id=party.id,
            name=party.display_name,
            bio=bio,
            cv=cv,
            stats=stats,
            inventions=inventions,
            relationships=relationships,
            nothing_published=not (bio or cv or inventions or relationships),
        )

    async def mine(self, principal: Principal) -> ProfileResponse:
        """Read the acting party's profile settings.

        Args:
            principal (Principal): Who is signed in.

        Returns:
            ProfileResponse: Bio, structured mini CV, published flag and version.
        """
        party = await find_party(self.session, principal.active_party_id)
        assert party is not None  # noqa: S101 - the session's active party exists
        return ProfileResponse(
            party_id=party.id,
            bio=party.bio,
            published=party.profile_published,
            version=party.version,
            cv=_parse_cv(party.profile_details),
        )

    async def save(self, principal: Principal, request: SaveProfileRequest) -> ProfileResponse:
        """Publish, change or withdraw the acting party's biography and structured mini CV.

        Args:
            principal (Principal): Who is signed in.
            request (SaveProfileRequest): Bio, optional CV, published flag and ``expected_version``.

        Returns:
            ProfileResponse: The saved settings.
        """
        check_context(principal, request.acting_party_id)
        require(principal, Capability.EDIT_PORTFOLIO, principal.active_party_id)
        party = await find_party(self.session, principal.active_party_id, lock=True)
        assert party is not None  # noqa: S101 - the session's active party exists
        check_expected(party.version, request.expected_version)
        party.bio, party.profile_published = request.bio, request.published
        if request.cv is not None:
            party.profile_details = request.cv.model_dump()
        party.version += 1
        await self.session.flush()
        await record_audit(
            self.session,
            action="profile.saved",
            subject_type="party",
            subject_id=str(party.id),
            actor_account_id=principal.account_id,
            actor_party_id=principal.active_party_id,
        )
        return ProfileResponse(
            party_id=party.id,
            bio=party.bio,
            published=party.profile_published,
            version=party.version,
            cv=_parse_cv(party.profile_details),
        )
