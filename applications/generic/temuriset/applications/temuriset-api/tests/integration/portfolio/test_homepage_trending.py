"""Homepage trend ranking over persisted, independently attributable partner saves."""

from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from httpx import AsyncClient
from sqlalchemy import delete, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.access.repository.sqlalchemy.models import MembershipRecord, OrganizationRecord, PartyRecord
from app.core import clock
from app.core.database import get_session_factory
from app.discovery.repository.sqlalchemy.models import SavedItemRecord
from app.identity.repository.sqlalchemy.models import AccountRecord
from app.moderation.repository.sqlalchemy.models import ListingSuspensionRecord, ReportRecord
from app.portfolio.repository.sqlalchemy.models import InventionVersionRecord
from tests.integration.portfolio.test_public_page import _set

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("clean_tables")]


async def _partner(session: AsyncSession, number: int, **overrides: object) -> tuple[UUID, UUID]:
    fields = dict(
        email=f"partner{number}@example.com",
        display_name=f"Mitra {number}",
        email_verified_at=clock.now(),
        persona="mitra",
        locale="id",
        time_zone="Asia/Jakarta",
    )
    account = AccountRecord(**(fields | overrides))
    session.add(account)
    await session.flush()
    party = PartyRecord(account_id=account.id, kind="personal", display_name=account.display_name)
    session.add(party)
    await session.flush()
    return account.id, party.id


def _save(subject: UUID, actor: tuple[UUID | None, UUID], when: datetime) -> SavedItemRecord:
    account, party = actor
    return SavedItemRecord(
        subject_type="INVENTION", subject_id=subject, saved_by_account_id=account, party_id=party, created_at=when
    )


async def _cards(visitor: AsyncClient) -> list[tuple[UUID, bool]]:
    response = await visitor.get("/api/v1/teasers/inventions")
    assert response.status_code == 200, response.text
    return [(UUID(row["id"]), row["is_trending"]) for row in response.json()]


async def test_recent_independent_activity_outranks_publication_date_and_never_reveals_hidden_pages(
    client: AsyncClient,
    new_client: Callable[[], AsyncClient],
    sign_up: Callable[..., Awaitable[dict]],
    published_invention: Callable[..., Awaitable[dict]],
) -> None:
    """A sixth independent partner beats a newer tie; removing consent and moderation still take effect."""
    owner = await sign_up(client, "inventor@example.com")
    party = owner["active_party_id"]
    subjects = []
    for number in range(6):
        invention = await published_invention(client, title=f"Inovasi {number}")
        assert (await _set(client, party, invention["id"])).status_code == 200
        subjects.append(UUID(invention["id"]))

    async with get_session_factory()() as session, session.begin():
        for number in range(6):
            actor = await _partner(session, number)
            session.add(_save(subjects[0], actor, clock.now()))
            if number < 5:
                session.add_all(_save(subject, actor, clock.now()) for subject in subjects[1:3])
    async with new_client() as visitor:
        assert await _cards(visitor) == [(subjects[0], True), (subjects[2], True), (subjects[1], True)]
        assert (await _set(client, party, str(subjects[0]), enabled=False)).status_code == 200
        async with get_session_factory()() as session, session.begin():
            report = ReportRecord(
                reporter_account_id=UUID(owner["account"]["id"]),
                reporter_party_id=UUID(party),
                category="OTHER",
                subject_type="INVENTION",
                subject_id=subjects[2],
                subject_label="Inovasi",
                reason="Review",
            )
            session.add(report)
            await session.flush()
            session.add(
                ListingSuspensionRecord(
                    subject_type="INVENTION",
                    subject_id=subjects[2],
                    report_id=report.id,
                    suspended_by_account_id=UUID(owner["account"]["id"]),
                )
            )
        assert await _cards(visitor) == [(subjects[1], True), (subjects[5], False), (subjects[4], False)]


async def test_only_independent_verified_partners_with_retained_saves_in_the_window_qualify(
    client: AsyncClient,
    new_client: Callable[[], AsyncClient],
    sign_up: Callable[..., Awaitable[dict]],
    published_invention: Callable[..., Awaitable[dict]],
) -> None:
    """Duplicate, anonymous, self, expired, future and ineligible saves cannot reach the minimum five."""
    owner = await sign_up(client, "owner@example.com", persona="mitra")
    organization = await client.post(
        "/api/v1/organizations",
        json={"name": "Pembuat inovasi", "kind": "company"},
        headers={"Idempotency-Key": "trending-organization"},
    )
    assert organization.status_code == 201, organization.text
    group = organization.json()
    assert (await client.put("/api/v1/me/context", json={"party_id": group["party_id"]})).status_code == 200
    invention = await published_invention(client)
    subject = UUID(invention["id"])
    assert (await _set(client, group["party_id"], str(subject))).status_code == 200
    now = clock.now()

    async with get_session_factory()() as session, session.begin():
        legit = [await _partner(session, number) for number in range(4)]
        session.add_all(_save(subject, actor, now) for actor in legit)
        # One person represents two parties. Both are independent of the owner, but count only once.
        other_group = OrganizationRecord(name="Partner Group", kind="company")
        session.add(other_group)
        await session.flush()
        additional_party = PartyRecord(
            kind="organization", organization_id=other_group.id, display_name="Partner Group"
        )
        session.add(additional_party)
        await session.flush()
        session.add(_save(subject, (legit[0][0], additional_party.id), now))
        # A personal save by a member of the owner, an owner-party save and a former member active when saving.
        personal_owner = UUID(owner["account"]["id"]), UUID(owner["active_party_id"])
        session.add(_save(subject, personal_owner, now))
        session.add(_save(subject, (personal_owner[0], UUID(group["party_id"])), now))
        ex_member = await _partner(session, 4)
        session.add(
            MembershipRecord(
                organization_id=UUID(group["id"]),
                account_id=ex_member[0],
                status="removed",
                capabilities=[],
                created_at=now - timedelta(days=3),
                revoked_at=now - timedelta(days=1),
            )
        )
        session.add(_save(subject, ex_member, now - timedelta(days=2)))
        for number, changes in enumerate(
            [{"kind": "demo"}, {"status": "suspended"}, {"email_verified_at": None}, {"persona": "inovator"}], start=5
        ):
            session.add(_save(subject, await _partner(session, number, **changes), now))
        session.add(_save(subject, (None, (await _partner(session, 9))[1]), now))
        session.add(_save(subject, await _partner(session, 10), now - timedelta(days=14, microseconds=1)))
        session.add(_save(subject, await _partner(session, 11), now + timedelta(microseconds=1)))

    async with new_client() as visitor:
        with clock.frozen(now):
            assert await _cards(visitor) == [(subject, False)]
            async with get_session_factory()() as session, session.begin():
                fifth = await _partner(session, 12)
                session.add(_save(subject, fifth, now - timedelta(days=14)))
            assert await _cards(visitor) == [(subject, True)]
            async with get_session_factory()() as session, session.begin():
                await session.execute(delete(SavedItemRecord).where(SavedItemRecord.saved_by_account_id == fifth[0]))
            assert await _cards(visitor) == [(subject, False)]


async def test_monthly_stars_rank_only_current_jakarta_month_saves(
    client: AsyncClient,
    new_client: Callable[[], AsyncClient],
    sign_up: Callable[..., Awaitable[dict]],
    published_invention: Callable[..., Awaitable[dict]],
) -> None:
    """
    Condition:
    - Four publications have one or more qualifying January saves. Two tie on publication time.
    - Other saves occur just before January, in February or from an unverified investor.

    Expected:
    - Three leaders appear in count, publication and ID order, including an older publication.
    - Releasing consent, removing a save and crossing midnight in Jakarta update the result on the next read.
    """
    owner = await sign_up(client, "stars-owner@example.com")
    party = owner["active_party_id"]
    ids = []
    for number in range(5):
        invention = await published_invention(client, title=f"Pilihan {number}")
        assert (await _set(client, party, invention["id"])).status_code == 200
        ids.append(UUID(invention["id"]))

    start = datetime(2026, 12, 31, 17, tzinfo=UTC)  # 00:00 on 1 January in Jakarta.
    february = datetime(2027, 1, 31, 17, tzinfo=UTC)
    end = february - timedelta(microseconds=1)
    first, second, third, fourth, outside = ids
    async with get_session_factory()() as session, session.begin():
        # All five publications predate this month's activity. Equal vote counts use publication date and UUID.
        for subject, age in zip(ids, [6, 4, 2, 2, 1], strict=True):
            await session.execute(
                update(InventionVersionRecord)
                .where(InventionVersionRecord.invention_id == subject)
                .values(published_at=start - timedelta(days=age))
            )
        voters = [await _partner(session, n) for n in range(4)]
        for subject, count in [(first, 3), (second, 2), (third, 2), (fourth, 2)]:
            session.add_all(_save(subject, actor, start) for actor in voters[:count])
        session.add_all(_save(outside, actor, start - timedelta(microseconds=1)) for actor in voters[:3])
        session.add(_save(outside, voters[3], february))
        session.add(_save(outside, await _partner(session, 9, email_verified_at=None), end))

    url = "/api/v1/teasers/inventions?selection=monthly"
    async with new_client() as guest:

        async def monthly_ids(at: datetime) -> list[UUID]:
            with clock.frozen(at):
                response = await guest.get(url)
            assert response.status_code == 200 and response.headers["Cache-Control"] == "no-store"
            assert all("partner_count" not in item and not item["is_trending"] for item in response.json())
            return [UUID(item["id"]) for item in response.json()]

        assert await monthly_ids(end) == [first, *sorted([third, fourth])]
        assert (await _set(client, party, str(first), enabled=False)).status_code == 200
        assert await monthly_ids(end) == [*sorted([third, fourth]), second]
        async with get_session_factory()() as session, session.begin():
            await session.execute(delete(SavedItemRecord).where(SavedItemRecord.subject_id.in_([third, fourth])))
        assert await monthly_ids(end) == [second]
        assert await monthly_ids(february) == [outside]
        assert await monthly_ids(datetime(2027, 2, 28, 17, tzinfo=UTC)) == []
