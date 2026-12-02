"""Anonymous scheduling totals through the same pitching lifecycle as the private workspace."""

from collections.abc import Callable
from datetime import timedelta

import pytest
from httpx import AsyncClient

from app.core import clock
from tests.factories.recipients import PROFILES, save_profile
from tests.integration.matching.conftest import World
from tests.integration.portfolio.test_public_page import _set
from tests.integration.scheduling.conftest import accept, approved, propose

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("clean_tables")]


async def test_public_pitch_agenda_follows_consent_approval_and_future_slots(
    world: World, new_client: Callable[[], AsyncClient]
) -> None:
    """
    Condition:
    - An approved project pitch gains a proposal, booking and replacement with the same recipient.
    Expected:
    - Count one distinct investor while a future time is being arranged, including before acceptance.
      Expired, completed-in-time and cancelled schedules disappear. Other inventions remain at zero.
      An opted-out owner and pages created before this feature never reveal the count.
    """
    owner = world.inventors.clients["rani"]
    party = world.inventors.parties["rani"]
    invention = world.inventors.inventions["F01"]
    recipient = world.recipients.clients["A"]
    # A generic profile can still offer a monetary pilot in the specific mandate being pitched.
    recipient_party = world.recipients.parties["A"]
    previous = (await recipient.get(f"/api/v1/partners/{recipient_party}")).json()
    changed = await save_profile(
        recipient,
        recipient_party,
        {**PROFILES["A"]["content"], "support_forms": ["Mentoring"]},
        version=previous["version"],
        key="generic-profile",
    )
    assert changed.status_code == 200, changed.text
    pitch = await approved(world)
    base = clock.now()
    future = [(base + timedelta(days=days)).isoformat() for days in (5, 6)]
    assert (await _set(owner, party, invention)).status_code == 200

    async with new_client() as visitor:

        async def count() -> int:
            response = await visitor.get("/api/v1/teasers/inventions")
            assert response.status_code == 200, response.text
            return next(card["pitching_investor_count"] for card in response.json() if card["id"] == invention)

        assert await count() == 0
        assert (await _set(owner, party, invention, show_pitching_activity=True)).status_code == 200
        assert await count() == 0
        second = world.inventors.inventions["F02"]
        second_owner = world.inventors.clients["dewi"]
        assert (
            await _set(second_owner, second_owner.headers["X-Acting-Party"], second, show_pitching_activity=True)
        ).status_code == 200
        with clock.frozen(base):
            proposal = await propose(recipient, pitch, future, "show-schedule")
            assert proposal.status_code == 201, proposal.text
            assert await count() == 1
            cards = (await visitor.get("/api/v1/teasers/inventions")).json()
            assert next(card["pitching_investor_count"] for card in cards if card["id"] == second) == 0
        with clock.frozen(base + timedelta(hours=72)):
            assert await count() == 0
        with clock.frozen(base):
            confirmed = await accept(owner, proposal.json(), 1, "book-public-schedule")
            assert confirmed.status_code == 200, confirmed.text
            meeting = confirmed.json()
            replacement = await propose(recipient, pitch, future, "replace", replaces_meeting_id=meeting["id"])
            assert replacement.status_code == 201, replacement.text
            assert await count() == 1
            cancelled = await recipient.post(
                f"/api/v1/schedule-proposals/{replacement.json()['id']}/cancel",
                json={
                    "acting_party_id": recipient.headers["X-Acting-Party"],
                    "expected_version": replacement.json()["version"],
                },
                headers={"Idempotency-Key": "cancel-replacement"},
            )
            assert cancelled.status_code == 200, cancelled.text
            assert await count() == 1
        with clock.frozen(base + timedelta(days=5)):
            assert await count() == 0
        with clock.frozen(base):
            assert (await _set(owner, party, invention)).status_code == 200  # older client omits permission
            assert await count() == 1
            assert (await _set(owner, party, invention, show_pitching_activity=False)).status_code == 200
            assert await count() == 0
            assert (await _set(owner, party, invention, show_pitching_activity=True)).status_code == 200
            cancelled = await owner.post(
                f"/api/v1/meetings/{meeting['id']}/cancel",
                json={"acting_party_id": party, "expected_version": meeting["version"]},
                headers={"Idempotency-Key": "cancel-booking"},
            )
            assert cancelled.status_code == 200, cancelled.text
            assert await count() == 0
