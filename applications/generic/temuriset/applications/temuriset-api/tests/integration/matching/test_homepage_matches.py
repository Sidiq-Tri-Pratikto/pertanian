"""Private homepage scores and their breakdown match the investor’s evaluated mandate."""

from collections.abc import Awaitable, Callable
from decimal import Decimal
from typing import Any
from uuid import uuid4

import pytest
from httpx import AsyncClient

from app.core.settings import get_settings
from tests.factories.moderation import grant_operator, suspend_listing
from tests.factories.recipients import OPPORTUNITIES, PROFILES, create_opportunity, move_opportunity, save_profile
from tests.integration.conftest import SignUp

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("clean_tables")]

HOME_MATCHES = "/api/v1/homepage/matches"


async def test_only_verified_investors_see_fit_for_owner_enabled_cards(
    client: AsyncClient,
    new_client: Callable[[], AsyncClient],
    sign_up: SignUp,
    published_invention: Callable[..., Awaitable[dict[str, Any]]],
) -> None:
    """
    Condition:
    - A public innovation has two differently scored active mandates for a verified investor.

    Expected:
    - Only the investor in the correct context sees the winning mandate’s eight scores while the card is public.
    """
    assert (await client.get(HOME_MATCHES)).status_code == 401

    owner = await sign_up(client, "homepage-owner@example.com")
    visible = await published_invention(client)
    private = await published_invention(client, "Saringan air yang tidak dipasang di halaman publik")
    public_page = await client.put(
        f"/api/v1/inventions/{visible['id']}/public-page",
        json={"acting_party_id": owner["active_party_id"], "expected_version": visible["version"], "enabled": True},
    )
    assert public_page.status_code == 200, public_page.text
    assert (await client.get(HOME_MATCHES)).json() == []
    public_card = (await client.get("/api/v1/teasers/inventions")).json()[0]
    assert {"breakdown", "mandate_title", "match_percentage"}.isdisjoint(public_card)

    async with new_client() as investor, new_client() as other_investor:
        principal = await sign_up(investor, "homepage-investor@example.com", persona="mitra")
        await sign_up(other_investor, "homepage-other-investor@example.com", persona="mitra")
        party = principal["active_party_id"]
        assert (await save_profile(investor, party, PROFILES["A"]["content"], intake_status="OPEN")).status_code == 200
        mandate = await create_opportunity(
            investor,
            party,
            {**OPPORTUNITIES["A1"]["content"], "keywords": ["air", "saringan"], "requirements": []},
        )
        assert mandate.status_code == 201, mandate.text
        mandate_body = mandate.json()
        active = await move_opportunity(investor, party, mandate_body["id"], "activate", mandate_body["version"])
        assert active.status_code == 200, active.text

        alternative = await create_opportunity(
            investor,
            party,
            {**OPPORTUNITIES["A1"]["content"], "title": "Topik lain", "keywords": ["lain"], "requirements": []},
            key="alternative-mandate",
        )
        assert alternative.status_code == 201, alternative.text
        body = alternative.json()
        assert (await move_opportunity(investor, party, body["id"], "activate", body["version"])).status_code == 200

        detail = await investor.get(f"/api/v1/inventions/{visible['id']}/fit")
        assert detail.status_code == 200, detail.text
        match, runner_up = detail.json()
        assert match["opportunity_id"] == mandate_body["id"]
        assert Decimal(match["fit"]["lower"]) > Decimal(runner_up["fit"]["lower"])
        assert match["breakdown"] != runner_up["breakdown"]
        assert match["eligibility"] == "ELIGIBLE" and match["relevant"] and match["availability"]["available"]
        lower_bound = int(Decimal(match["fit"]["lower"]))
        assert lower_bound > 0

        stale = await investor.get(HOME_MATCHES, params={"acting_party_id": owner["active_party_id"]})
        assert stale.json()["error"]["code"] == "STALE_CONTEXT"
        homepage = await investor.get(HOME_MATCHES, params={"acting_party_id": party})
        assert homepage.status_code == 200, homepage.text
        assert homepage.headers["Cache-Control"] == "private, no-store"
        aspects = [{k: aspect[k] for k in ("id", "score", "status")} for aspect in match["breakdown"]]
        assert len(aspects) == 8
        assert any(aspect["status"] == "UNKNOWN" and aspect["score"] is None for aspect in aspects)
        assert any(aspect["status"] == "NOT_APPLICABLE" and aspect["score"] is None for aspect in aspects)
        assert homepage.json() == [
            {
                "invention_id": visible["id"],
                "match_percentage": lower_bound,
                "mandate_title": match["title"],
                "breakdown": aspects,
            }
        ]
        requested = [("invention_id", id_) for id_ in (private["id"], visible["id"], visible["id"], str(uuid4()))]
        batch = await investor.get(HOME_MATCHES, params=requested)
        assert batch.status_code == 200 and batch.headers["Cache-Control"] == "private, no-store"
        assert batch.json() == homepage.json()
        assert (await other_investor.get(HOME_MATCHES)).json() == [
            {"invention_id": visible["id"], "match_percentage": None, "mandate_title": None, "breakdown": []}
        ]

        latest = (await client.get(f"/api/v1/inventions/{visible['id']}")).json()
        removed = await client.put(
            f"/api/v1/inventions/{visible['id']}/public-page",
            json={"acting_party_id": owner["active_party_id"], "expected_version": latest["version"], "enabled": False},
        )
        assert removed.status_code == 200, removed.text
        assert (await investor.get(HOME_MATCHES)).json() == []
        assert (await investor.get(HOME_MATCHES, params=requested)).json() == []


async def test_catalogue_match_batch_preserves_order_and_ignores_hidden_or_self_owned_ids(
    client: AsyncClient,
    new_client: Callable[[], AsyncClient],
    sign_up: SignUp,
    published_invention: Callable[..., Awaitable[dict[str, Any]]],
) -> None:
    """Beyond the three highlights, a bounded private batch follows catalogue order and live publication rules."""
    owner = await sign_up(client, "catalogue-fit-owner@example.com")

    async def enable(author: AsyncClient, party: str, title: str) -> str:
        invention = await published_invention(author, title)
        response = await author.put(
            f"/api/v1/inventions/{invention['id']}/public-page",
            json={"acting_party_id": party, "expected_version": invention["version"], "enabled": True},
        )
        assert response.status_code == 200, response.text
        return invention["id"]

    ids = [await enable(client, owner["active_party_id"], f"Katalog fit {index}") for index in range(5)]
    highlighted = {card["id"] for card in (await client.get("/api/v1/teasers/inventions")).json()}
    assert ids[0] not in highlighted
    async with new_client() as investor, new_client() as operator:
        account = await sign_up(investor, "catalogue-fit-investor@example.com", persona="mitra")
        own_id = await enable(investor, account["active_party_id"], "Karya saya sendiri")
        await suspend_listing(operator, await grant_operator(operator, sign_up), "INVENTION", ids[3])
        archived = (await client.get(f"/api/v1/inventions/{ids[2]}")).json()
        response = await client.post(
            f"/api/v1/inventions/{ids[2]}/archive",
            json={"acting_party_id": owner["active_party_id"], "expected_version": archived["version"]},
            headers={"Idempotency-Key": "archive-catalogue-fit"},
        )
        assert response.status_code == 200, response.text
        selected = [ids[1], ids[0], ids[3], own_id, ids[1], ids[2]]
        batch = await investor.get(HOME_MATCHES, params=[("invention_id", id_) for id_ in selected])
        assert batch.status_code == 200, batch.text
        assert [row["invention_id"] for row in batch.json()] == [ids[1], ids[0]]
        assert all(row["match_percentage"] is None and not row["breakdown"] for row in batch.json())
        too_many = await investor.get(HOME_MATCHES, params=[("invention_id", ids[0])] * 13)
        assert too_many.status_code == 422


async def test_demo_investor_sees_private_card_matches_only_when_demo_mode_is_enabled(
    client: AsyncClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """
    Condition:
    - A labelled demo investor signs in with an active mandate and requests private card matches.

    Expected:
    - When DEMO_MODE is enabled, the investor receives their private overall percentage and 8-aspect breakdown.
    - When DEMO_MODE is disabled, demo accounts receive no card match results.
    """
    monkeypatch.setattr(get_settings(), "demo_mode", True)
    reset = await client.post("/api/v1/demo/reset")
    assert reset.status_code == 200, reset.text

    signed_in = await client.post("/api/v1/demo/sign-in", json={"key": "investor-a"})
    assert signed_in.status_code == 200, signed_in.text
    party = signed_in.json()["active_party_id"]

    catalogue = await client.get("/api/v1/teasers/inventions/search")
    assert catalogue.status_code == 200, catalogue.text
    product_id = catalogue.json()["items"][0]["id"]

    with_demo = await client.get(HOME_MATCHES, params=[("acting_party_id", party), ("invention_id", product_id)])
    assert with_demo.status_code == 200, with_demo.text
    assert with_demo.headers["Cache-Control"] == "private, no-store"
    rows = with_demo.json()
    assert len(rows) == 1
    assert rows[0]["invention_id"] == product_id
    assert rows[0]["match_percentage"] is not None
    assert rows[0]["mandate_title"] == "Pendanaan pilot pertanian"
    assert len(rows[0]["breakdown"]) == 8

    monkeypatch.setattr(get_settings(), "demo_mode", False)
    without_demo = await client.get(HOME_MATCHES, params=[("acting_party_id", party), ("invention_id", product_id)])
    assert without_demo.status_code == 200, without_demo.text
    assert without_demo.json() == []
