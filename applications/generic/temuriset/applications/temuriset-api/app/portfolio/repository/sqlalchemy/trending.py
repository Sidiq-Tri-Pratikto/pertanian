"""Recent independent partner activity for the public homepage (PRD FR10)."""

from datetime import timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func, or_, select
from sqlalchemy.sql.selectable import Subquery

from app.access.repository.sqlalchemy.models import MembershipRecord, PartyRecord
from app.core import clock
from app.discovery.repository.sqlalchemy.models import SavedItemRecord
from app.identity.repository.sqlalchemy.models import AccountRecord
from app.portfolio.repository.sqlalchemy.models import InventionRecord

_TREND_WINDOW = timedelta(days=14)
_MINIMUM_PARTNERS = 5


def ranked_partner_saves(*, monthly: bool) -> Subquery:
    """Count at most one recent save per person and represented party; return only qualifying inventions."""
    save, account, owner, member = SavedItemRecord, AccountRecord, PartyRecord, MembershipRecord
    now = clock.now()
    if monthly:
        start = now.astimezone(ZoneInfo("Asia/Jakarta")).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    else:
        start = now - _TREND_WINDOW
    owner_member = select(member.id).where(
        member.account_id == save.saved_by_account_id,
        member.organization_id == owner.organization_id,
        or_(
            member.status == "active",
            and_(member.created_at <= save.created_at, member.revoked_at >= save.created_at),
        ),
    )
    # A person acting for several parties contributes their earliest qualifying save in the window.
    per_person = (
        select(
            save.subject_id,
            save.party_id,
            func.row_number()
            .over(partition_by=(save.subject_id, save.saved_by_account_id), order_by=(save.created_at, save.id))
            .label("person_rank"),
        )
        .select_from(save)
        .join(account, account.id == save.saved_by_account_id)
        .join(InventionRecord, InventionRecord.id == save.subject_id)
        .join(owner, owner.id == InventionRecord.managing_party_id)
        .where(
            save.subject_type == "INVENTION",
            save.created_at.between(start, now),
            account.kind == "user",
            account.persona == "mitra",
            account.status == "active",
            account.email_verified_at.is_not(None),
            save.party_id != owner.id,
            owner.account_id.is_distinct_from(save.saved_by_account_id),
            ~owner_member.exists(),
        )
        .subquery()
    )
    distinct_partners = func.count(per_person.c.party_id.distinct())
    counts = (
        select(per_person.c.subject_id, distinct_partners.label("partner_count"))
        .where(per_person.c.person_rank == 1)
        .group_by(per_person.c.subject_id)
    )
    if not monthly:
        counts = counts.having(distinct_partners >= _MINIMUM_PARTNERS)
    return counts.subquery()
