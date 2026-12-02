"""Relationship storage."""

from uuid import UUID

from sqlalchemy import Numeric, String, and_, case, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.access.repository.sqlalchemy.models import PartyRecord
from app.identity.repository.sqlalchemy.models import AccountRecord
from app.intake.repository.sqlalchemy.models import OpportunityVersionRecord
from app.pitches.repository.sqlalchemy.models import PitchDecisionRecord, PitchRecord, PitchSubmissionRecord
from app.portfolio.repository.sqlalchemy.models import InventionRecord
from app.relationships.repository.sqlalchemy.models import (
    PartnershipConfirmationRecord,
    PartnershipRecord,
    PartnershipRestrictionRecord,
    PartnershipVersionRecord,
)


class SqlAlchemyRelationshipRepository:
    """Writes and reads partnerships, versions, confirmations and restrictions."""

    def __init__(self, session: AsyncSession) -> None:
        """Bind to the session.

        Args:
            session (AsyncSession): The request's session.
        """
        self.session = session

    async def add[RecordT](self, record: RecordT) -> RecordT:
        """Insert a record.

        Args:
            record (RecordT): Any relationship record.

        Returns:
            RecordT: The stored record.
        """
        self.session.add(record)
        await self.session.flush()
        return record

    async def find(self, partnership_id: UUID, *, lock: bool = False) -> PartnershipRecord | None:
        """Find a partnership.

        Args:
            partnership_id (UUID): The partnership.
            lock (bool, optional): Lock it for a change. Defaults to False.

        Returns:
            PartnershipRecord | None: The partnership.
        """
        query = select(PartnershipRecord).where(PartnershipRecord.id == partnership_id)
        if lock:
            query = query.with_for_update().execution_options(populate_existing=True)
        return await self.session.scalar(query)

    async def of_pitches(self, pitch_ids: list[UUID]) -> list[PartnershipRecord]:
        """List the partnerships of pitches.

        Args:
            pitch_ids (list[UUID]): Pitches.

        Returns:
            list[PartnershipRecord]: Partnerships.
        """
        return list(
            await self.session.scalars(select(PartnershipRecord).where(PartnershipRecord.pitch_id.in_(pitch_ids)))
        )

    async def of_party(self, party_id: UUID) -> list[PartnershipRecord]:
        """List a party's partnerships, oldest first.

        Args:
            party_id (UUID): The party.

        Returns:
            list[PartnershipRecord]: Partnerships.
        """
        query = select(PartnershipRecord).where(
            or_(PartnershipRecord.requester_party_id == party_id, PartnershipRecord.recipient_party_id == party_id)
        )
        return list(await self.session.scalars(query.order_by(PartnershipRecord.created_at)))

    async def partnerships_of_portfolios(
        self, inventions: list[UUID]
    ) -> list[tuple[UUID, str | None, PartnershipRecord]]:
        """Find agreements the cards' managing parties entered on the innovation side."""
        query = (
            select(
                InventionRecord.id, case((PartyRecord.profile_published, PartyRecord.display_name)), PartnershipRecord
            )
            .select_from(InventionRecord)
            .join(PartyRecord, PartyRecord.id == InventionRecord.managing_party_id)
            .join(PartnershipRecord, PartnershipRecord.requester_party_id == InventionRecord.managing_party_id)
            .where(
                InventionRecord.id.in_(inventions),
                PartnershipRecord.recipient_party_id != PartnershipRecord.requester_party_id,
                PartnershipRecord.contested.is_(False),
            )
        )
        return [
            (invention, manager_name, record) for invention, manager_name, record in await self.session.execute(query)
        ]

    async def funding_for_inventions(self, ids: list[UUID]) -> list[tuple[UUID, PartnershipRecord]]:
        """Read linked equity and projects with an approved request for, and offer of, financial support."""
        partnership, pitch = PartnershipRecord, PitchRecord
        decision, submission, offer = PitchDecisionRecord, PitchSubmissionRecord, OpportunityVersionRecord
        financial_project = (
            select(submission.id)
            .join(
                decision,
                and_(decision.pitch_id == submission.pitch_id, decision.submission_number == submission.number),
            )
            .join(offer, cast(offer.id, String) == submission.snapshot["opportunity"]["version_id"].astext)
            .where(
                submission.pitch_id == pitch.id,
                decision.decision == "APPROVE",
                decision.decided_by_party_id == partnership.recipient_party_id,
                submission.snapshot["source"]["support_forms"].contains(["project_funding"]),
                offer.opportunity_id == pitch.opportunity_id,
                offer.relationship_forms.contains(["PROJECT"]),
                offer.financial["subject"].astext.in_(["partner", "investorCheck"]),
                cast(offer.financial["max"].astext, Numeric) > 0,
            )
            .exists()
        )
        query = (
            select(InventionRecord.id, partnership)
            .select_from(partnership)
            .join(pitch, pitch.id == partnership.pitch_id)
            .join(
                InventionRecord,
                and_(
                    InventionRecord.managing_party_id == partnership.requester_party_id,
                    partnership.invention_ids.contains(func.jsonb_build_array(cast(InventionRecord.id, String))),
                ),
            )
            .where(
                InventionRecord.id.in_(ids),
                partnership.contested.is_(False),
                partnership.recipient_party_id != partnership.requester_party_id,
                or_(partnership.type == "EQUITY", and_(partnership.type == "PROJECT", financial_project)),
            )
        )
        return [(invention_id, record) for invention_id, record in await self.session.execute(query)]

    async def versions(self, partnership_ids: list[UUID]) -> list[PartnershipVersionRecord]:
        """List versions of partnerships, in number order.

        Args:
            partnership_ids (list[UUID]): Partnerships.

        Returns:
            list[PartnershipVersionRecord]: Versions.
        """
        query = select(PartnershipVersionRecord).where(PartnershipVersionRecord.partnership_id.in_(partnership_ids))
        return list(await self.session.scalars(query.order_by(PartnershipVersionRecord.number)))

    async def confirmations(
        self, version_ids: list[UUID], *, active_users_only: bool = False
    ) -> list[PartnershipConfirmationRecord]:
        """List confirmations of versions.

        Args:
            version_ids (list[UUID]): Versions.
            active_users_only: Select confirmations issued by active, email-verified real accounts.

        Returns:
            list[PartnershipConfirmationRecord]: Confirmations.
        """
        query = select(PartnershipConfirmationRecord).where(PartnershipConfirmationRecord.version_id.in_(version_ids))
        if active_users_only:
            query = query.join(
                AccountRecord, AccountRecord.id == PartnershipConfirmationRecord.confirmed_by_account_id
            ).where(
                AccountRecord.kind == "user",
                AccountRecord.status == "active",
                AccountRecord.email_verified_at.is_not(None),
            )
        return list(await self.session.scalars(query.order_by(PartnershipConfirmationRecord.created_at)))

    async def restrictions(self, partnership_ids: list[UUID]) -> list[PartnershipRestrictionRecord]:
        """List restrictions of partnerships, oldest first.

        Args:
            partnership_ids (list[UUID]): Partnerships.

        Returns:
            list[PartnershipRestrictionRecord]: Restrictions.
        """
        query = select(PartnershipRestrictionRecord).where(
            PartnershipRestrictionRecord.partnership_id.in_(partnership_ids)
        )
        return list(await self.session.scalars(query.order_by(PartnershipRestrictionRecord.created_at)))
