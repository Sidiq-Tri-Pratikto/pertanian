"""Anonymous, deduplicated investor activity for an owner's public invention card."""

from uuid import UUID

from sqlalchemy import Numeric, String, and_, cast, func, literal, or_, select
from sqlalchemy.orm import aliased
from sqlalchemy.sql import ColumnElement
from sqlalchemy.sql.selectable import ScalarSelect

from app.core import clock
from app.identity.repository.sqlalchemy.models import AccountRecord
from app.intake.repository.sqlalchemy.models import OpportunityVersionRecord, PartnerProfileRecord
from app.pitches.repository.sqlalchemy.models import PitchDecisionRecord, PitchRecord, PitchSubmissionRecord
from app.portfolio.repository.sqlalchemy.models import InventionVersionRecord
from app.scheduling.repository.sqlalchemy.models import MeetingRecord, ScheduleProposalRecord, ScheduleSlotRecord
from app.scheduling.service.expiry import PROPOSAL_LIFETIME


def pitching_investor_count(invention_id: ColumnElement[UUID], owner_id: ColumnElement[UUID]) -> ScalarSelect[int]:
    """Count investors with live proposals or upcoming confirmed meetings on pitches about this invention.

    Match the invention version in the approved, frozen submission. A later company-funding link or
    a revised submission never attaches a meeting to an invention the parties did not discuss.
    """
    now = clock.now()
    pitch, submission, decision = PitchRecord, PitchSubmissionRecord, PitchDecisionRecord
    partner, version, target = PartnerProfileRecord, InventionVersionRecord, OpportunityVersionRecord
    sender, approver = aliased(AccountRecord), aliased(AccountRecord)
    proposal, slot, meeting = ScheduleProposalRecord, ScheduleSlotRecord, MeetingRecord
    open_slots = (
        select(proposal.id)
        .join(slot, slot.proposal_id == proposal.id)
        .where(
            proposal.pitch_id == pitch.id,
            proposal.state == "OPEN",
            proposal.created_at > now - PROPOSAL_LIFETIME,
            slot.starts_at > now,
        )
        .exists()
    )
    future_meeting = (
        select(meeting.id)
        .where(meeting.pitch_id == pitch.id, meeting.state == "CONFIRMED", meeting.starts_at > now)
        .exists()
    )
    sent_version = func.jsonb_build_array(
        func.jsonb_build_object(literal("version_id", type_=String), cast(version.id, String))
    )
    return (
        select(func.count(pitch.recipient_party_id.distinct()))
        .select_from(pitch)
        .join(partner, partner.party_id == pitch.recipient_party_id)
        .join(decision, and_(decision.pitch_id == pitch.id, decision.decided_by_party_id == pitch.recipient_party_id))
        .join(submission, and_(submission.pitch_id == pitch.id, submission.number == decision.submission_number))
        .outerjoin(
            target,
            and_(
                target.opportunity_id == pitch.opportunity_id,
                cast(target.id, String) == submission.snapshot["opportunity"]["version_id"].astext,
            ),
        )
        .join(sender, sender.id == submission.submitted_by_account_id)
        .join(approver, approver.id == decision.decided_by_account_id)
        .join(version, version.invention_id == invention_id)
        .where(
            pitch.requester_party_id == owner_id,
            pitch.recipient_party_id != owner_id,
            pitch.active.is_(True),
            pitch.status == "APPROVED_FOR_DISCUSSION",
            decision.decision == "APPROVE",
            submission.snapshot["inventions"].contains(sent_version),
            partner.source == "OWNER_CONFIRMED",
            or_(
                partner.support_forms.overlap(
                    ["project_funding", "Pendanaan proyek", "Project funding", "Ekuitas", "Equity"]
                ),
                partner.relationship_forms.contains(["EQUITY"]),
                partner.range_subject == "investorCheck",
                target.relationship_forms.contains(["EQUITY"]),
                target.financial["subject"].astext == "investorCheck",
                and_(
                    target.relationship_forms.contains(["PROJECT"]),
                    target.financial["subject"].astext == "partner",
                    cast(target.financial["max"].astext, Numeric) > 0,
                ),
            ),
            sender.kind == "user",
            sender.status == "active",
            sender.email_verified_at.is_not(None),
            approver.kind == "user",
            approver.status == "active",
            approver.email_verified_at.is_not(None),
            or_(open_slots, future_meeting),
        )
        .scalar_subquery()
    )
