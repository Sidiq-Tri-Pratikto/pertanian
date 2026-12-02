"""Public investor counts use the parties' effective, voluntarily disclosed financial relationships."""

from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from uuid import UUID

import pytest
from httpx import AsyncClient
from sqlalchemy import select, update

from app.core import clock
from app.core.database import get_session_factory
from app.identity.repository.sqlalchemy.models import AccountRecord
from app.relationships.repository.sqlalchemy.models import PartnershipConfirmationRecord
from tests.integration.matching.conftest import World
from tests.integration.pitches.conftest import client_of
from tests.integration.portfolio.test_public_page import _set
from tests.integration.relationships.conftest import ALL, VALUES, confirm, met, partnership_action, propose_partnership

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("clean_tables")]


async def counts(visitor: AsyncClient) -> dict[str, int]:
    response = await visitor.get("/api/v1/teasers/inventions")
    assert response.status_code == 200, response.text
    return {card["id"]: card["supporting_investor_count"] for card in response.json()}


async def histories(visitor: AsyncClient) -> dict[str, tuple[int | None, str | None]]:
    response = await visitor.get("/api/v1/teasers/inventions")
    assert response.status_code == 200
    return {
        card["id"]: (card["portfolio_partnership_count"], card["portfolio_manager_name"]) for card in response.json()
    }


async def test_confirmed_financial_project_obeys_corrections_start_date_and_disclosure(
    world: World, new_client: Callable[[], AsyncClient]
) -> None:
    """Only effective, started and publicly financial agreements count; a pending update preserves the prior version."""
    rani, party = client_of(world, "F01")
    investor = world.recipients.clients["A"]
    invention = world.inventors.inventions["F01"]
    assert (await _set(rani, party, invention)).status_code == 200
    pitch = await met(world)
    project = (await propose_partnership(rani, pitch, values={**VALUES, "start_date": "2026-01-01"})).json()
    async with new_client() as visitor:
        assert (await counts(visitor))[invention] == 0
        assert (await histories(visitor))[invention] == (None, None)
        assert (await confirm(investor, project, ["type", "amount"], "funded")).is_success
        with clock.frozen(datetime(2026, 5, 1, tzinfo=UTC)):
            assert (await counts(visitor))[invention] == 1
            correction = (
                await partnership_action(
                    rani,
                    project,
                    "corrections",
                    "later-start",
                    version=1,
                    values={**VALUES, "start_date": "2026-06-01"},
                )
            ).json()
            assert (await counts(visitor))[invention] == 1
            assert (await confirm(rani, correction, ALL, "agree-owner")).is_success
            assert (await confirm(investor, correction, ["type", "amount"], "agree-investor")).is_success
            assert (await counts(visitor))[invention] == 0
            assert (await histories(visitor))[invention] == (None, None)
        with clock.frozen(datetime(2026, 6, 1, tzinfo=UTC)):
            assert (await counts(visitor))[invention] == 1
            assert (
                await partnership_action(investor, correction, "restrictions", "hide-amount", field="amount")
            ).is_success
            assert (await counts(visitor))[invention] == 0
            assert (await histories(visitor))[invention] == (1, None)


async def test_equity_links_each_innovation_and_contestation_hides_it(
    world: World, new_client: Callable[[], AsyncClient]
) -> None:
    """One investor in a confirmed equity relationship supports each linked invention once. Its name stays private."""
    owner, party = client_of(world, "FRaise01")
    investor = world.recipients.clients["B"]
    inventions = [world.inventors.inventions[key] for key in ("F04", "F05")]
    for invention in inventions:
        assert (await _set(owner, party, invention)).is_success
    pitch = await met(world, "FRaise01", "B1", "B")
    project = (
        await propose_partnership(owner, pitch, type="EQUITY", values={**VALUES, "start_date": "2020-01-01"})
    ).json()
    assert (await confirm(investor, project, ["type"], "confirmed-equity")).is_success
    async with new_client() as visitor:
        assert await counts(visitor) == dict.fromkeys(inventions, 1)
        assert await histories(visitor) == dict.fromkeys(inventions, (1, None))
        response = await visitor.get("/api/v1/teasers/inventions")
        assert world.recipients.parties["B"] not in response.text
        assert (
            await partnership_action(investor, project, "request-review", "contest", reason="Perlu diperiksa")
        ).is_success
        assert await counts(visitor) == dict.fromkeys(inventions, 0)
        assert await histories(visitor) == dict.fromkeys(inventions, (None, None))


@pytest.mark.parametrize("fixture", ["F06", "F01"])
async def test_confirmed_mentoring_project_is_not_an_investor(
    world: World, new_client: Callable[[], AsyncClient], fixture: str
) -> None:
    """Mentoring valued in money stays out of the count, even if the innovator originally asked for funding."""
    owner, party = client_of(world, fixture)
    investor = world.recipients.clients["A"]
    invention = world.inventors.inventions[fixture]
    assert (await _set(owner, party, invention)).is_success
    pitch = await met(world, fixture, "A3", "A")
    project = (await propose_partnership(owner, pitch, values={**VALUES, "start_date": "2020-01-01"})).json()
    assert (await confirm(investor, project, ALL, "mentoring")).is_success
    async with new_client() as visitor:
        assert (await counts(visitor))[invention] == 0
        assert (await histories(visitor))[invention] == (1, None)


async def test_portfolio_history_uses_the_managing_party_and_current_consent(
    world: World, new_client: Callable[[], AsyncClient], published_invention: Callable[..., Awaitable[dict]]
) -> None:
    """
    Condition:
    - Two inventors use the same free-text credit, and one confirms a licensing agreement.
    Expected:
    - Only the owner's cards carry portfolio history. The owner's name follows profile publication.
    - Once all allowed fields are withdrawn both pieces of public evidence disappear.
    """
    owner, party = client_of(world, "F01")
    other, other_party = client_of(world, "F02")
    inventor_card, unrelated_card = [world.inventors.inventions[key] for key in ("F01", "F02")]
    sibling_card = (await published_invention(owner, title="Produk lain dari portofolio ini"))["id"]
    for client, managing_party, invention in (
        (owner, party, inventor_card),
        (owner, party, sibling_card),
        (other, other_party, unrelated_card),
    ):
        assert (await _set(client, managing_party, invention, creator_name="Tim Bersama")).is_success

    pitch = await met(world)
    license = (
        await propose_partnership(owner, pitch, type="LICENSE", values={**VALUES, "start_date": "2020-01-01"})
    ).json()
    recipient = world.recipients.clients["A"]
    assert (await confirm(recipient, license, ["scope"], "allow-scope")).is_success
    profile = (await owner.get("/api/v1/profiles/me")).json()
    async with new_client() as visitor:
        assert await histories(visitor) == {
            inventor_card: (1, None),
            sibling_card: (1, None),
            unrelated_card: (None, None),
        }
        published = await owner.put(
            "/api/v1/profiles/me",
            json={"acting_party_id": party, "expected_version": profile["version"], "published": True},
        )
        assert published.is_success
        name = (await visitor.get(f"/api/v1/profiles/{party}")).json()["name"]
        assert name != "Tim Bersama"
        assert await histories(visitor) == {
            inventor_card: (1, name),
            sibling_card: (1, name),
            unrelated_card: (None, None),
        }
        assert (
            await owner.put(
                "/api/v1/profiles/me",
                json={"acting_party_id": party, "expected_version": published.json()["version"], "published": False},
            )
        ).is_success
        assert (await histories(visitor))[inventor_card] == (1, None)
        assert (await partnership_action(recipient, license, "restrictions", "hide-scope", field="scope")).is_success
        assert (await histories(visitor))[inventor_card] == (None, None)


async def test_portfolio_history_requires_two_independent_real_signers(
    world: World, new_client: Callable[[], AsyncClient]
) -> None:
    """
    Condition:
    - An otherwise public agreement is confirmed in two party contexts by a demo account or one real human.
    Expected:
    - It supplies no public reputation even though a partnership record exists.
    """
    owner, party = client_of(world, "F01")
    card = world.inventors.inventions["F01"]
    assert (await _set(owner, party, card)).is_success
    pitch = await met(world)
    project = (await propose_partnership(owner, pitch, values={**VALUES, "start_date": "2020-01-01"})).json()
    recipient = world.recipients.clients["A"]
    assert (await confirm(recipient, project, ["type"], "publish-type")).is_success
    async with new_client() as visitor:
        assert (await histories(visitor))[card][0] == 1
        async with get_session_factory()() as session, session.begin():
            signatures = list(await session.scalars(select(PartnershipConfirmationRecord)))
            requester = next(row for row in signatures if row.party_id == UUID(party))
            partner = next(row for row in signatures if row.party_id != UUID(party))
            person, counterpart, signature = (
                requester.confirmed_by_account_id,
                partner.confirmed_by_account_id,
                partner.id,
            )
            await session.execute(update(AccountRecord).where(AccountRecord.id == counterpart).values(kind="demo"))
        assert (await histories(visitor))[card] == (None, None)
        async with get_session_factory()() as session, session.begin():
            await session.execute(update(AccountRecord).where(AccountRecord.id == counterpart).values(kind="user"))
            await session.execute(
                update(PartnershipConfirmationRecord)
                .where(PartnershipConfirmationRecord.id == signature)
                .values(confirmed_by_account_id=person)
            )
        assert (await histories(visitor))[card] == (None, None)
