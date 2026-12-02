"""The public invention page and its photo, through HTTP against Postgres (spec 051)."""

from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any
from uuid import UUID

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.core.database import get_session_factory
from app.discovery.service.projection import refresh_invention
from app.identity.repository.sqlalchemy.models import AccountRecord
from app.subscriptions.service.service import SubscriptionService
from tests.factories.inventors import SUPPORT_REQUESTS, publish_invention, upload_document
from tests.unit.documents.test_public_image import SECRET, _jpeg

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("clean_tables")]

FIELD_TEST = "Dua siklus pengeringan selesai di satu koperasi. Hasil dilaporkan oleh inovator."


@pytest.fixture
async def inventor(
    client: AsyncClient, sign_up: Callable[..., Awaitable[dict]]
) -> AsyncIterator[tuple[AsyncClient, str]]:
    """Rani, signed in, acting as herself."""
    me = await sign_up(client, "rani@example.com", name="Rani")
    client.headers["X-Acting-Party"] = me["active_party_id"]
    yield client, me["active_party_id"]


async def _photo(client: AsyncClient, party: str) -> dict[str, Any]:
    """Upload a JPEG that carries a fake location; return the choice the page form sends."""
    await upload_document(client, party, "Foto prototipe", content=_jpeg(), media_type="image/jpeg")
    document = next(
        item for item in (await client.get("/api/v1/documents")).json() if item["title"] == "Foto prototipe"
    )
    return {"document_id": document["id"], "version": max(version["number"] for version in document["versions"])}


async def _set(client: AsyncClient, party: str, invention: str, **fields: Any) -> Any:
    current = (await client.get(f"/api/v1/inventions/{invention}")).json()
    body = {"acting_party_id": party, "expected_version": current["version"], "enabled": True, **fields}
    return await client.put(f"/api/v1/inventions/{invention}/public-page", json=body)


async def test_the_homepage_lists_the_three_newest_opted_in_public_pages(
    inventor: tuple[AsyncClient, str],
    new_client: Callable[[], AsyncClient],
    published_invention: Callable[..., Awaitable[dict]],
) -> None:
    """
    Condition:
    - An inventor has four owner-enabled pages and one more recent invention included only in investor alerts.
      The most recent enabled page is written in English.

    Expected:
    - Signed out, the homepage lists exactly three eligible current publications in descending publication order.
      Investor-alert consent alone is insufficient. Only card fields are returned, without shared caching.
    """
    client, party = inventor
    endpoint = "/api/v1/teasers/inventions"
    async with new_client() as visitor:
        assert (await visitor.get(endpoint)).json() == []

        public_ids = []
        for number in range(4):
            invention = await published_invention(client, title=f"Inovasi {number}")
            public_ids.append(invention["id"])
            page = await _set(client, party, invention["id"], content_locale="en" if number == 3 else "id")
            assert page.status_code == 200, page.text
        excluded = await published_invention(client, title="Khusus kabar investor")
        digest = await client.put(
            f"/api/v1/inventions/{excluded['id']}/investor-digest",
            json={"acting_party_id": party, "expected_version": excluded["version"], "enabled": True},
        )
        assert digest.status_code == 200, digest.text
        assert (await visitor.get(f"{endpoint}/{excluded['id']}")).status_code == 200

        listing = await visitor.get(endpoint)

    assert listing.status_code == 200, listing.text
    assert listing.headers["Cache-Control"] == "no-store"
    items = listing.json()
    assert [item["id"] for item in items] == public_ids[::-1][:3]
    assert [item["title"] for item in items] == ["Inovasi 3", "Inovasi 2", "Inovasi 1"]
    assert items[0]["content_locale"] == "en"
    assert items[0]["saved_count"] == 0
    assert items[0]["tkt_level"] is None
    assert set(items[0]) == {
        "id",
        "title",
        "summary",
        "sector",
        "content_locale",
        "published_at",
        "creator_name",
        "institution_name",
        "pitching_investor_count",
        "supporting_investor_count",
        "portfolio_partnership_count",
        "portfolio_manager_name",
        "is_trending",
        "saved_count",
        "tkt_level",
        "photo",
        "funding",
    }


async def test_guests_search_the_full_catalogue_by_public_title_and_credited_creator(
    inventor: tuple[AsyncClient, str],
    new_client: Callable[[], AsyncClient],
    published_invention: Callable[..., Awaitable[dict]],
    sign_up: Callable[..., Awaitable[dict]],
) -> None:
    """Search beyond the three highlights, page through distinct results, and honor live byline consent."""
    client, party = inventor
    endpoint = "/api/v1/teasers/inventions/search"
    ids = []
    for number in range(13):
        item = await published_invention(client, title=f"Peta {number} untuk pengguna")
        credit = "Hélène Putri %_/" if number == 0 else "Studio Peta"
        assert (await _set(client, party, item["id"], creator_name=credit)).status_code == 200
        ids.append(item["id"])
    hidden = await published_invention(client, title="Peta privat")
    current = (await client.get(f"/api/v1/inventions/{ids[0]}")).json()
    draft = await client.put(
        f"/api/v1/inventions/{ids[0]}/draft",
        json={"acting_party_id": party, "expected_version": current["version"], "title": "Nama rahasia"},
        headers={"Idempotency-Key": "public-search-later-draft"},
    )
    assert draft.status_code == 200, draft.text
    assert (
        await client.put(
            f"/api/v1/inventions/{hidden['id']}/investor-digest",
            json={"acting_party_id": party, "expected_version": hidden["version"], "enabled": True},
        )
    ).status_code == 200

    async with get_session_factory()() as session, session.begin():
        await refresh_invention(session, UUID(ids[0]))
    async with new_client() as investor:
        account = await sign_up(investor, "catalogue@example.com", persona="mitra")
        assert (
            await investor.put(
                f"/api/v1/saved-items/INVENTION/{ids[0]}", json={"acting_party_id": account["active_party_id"]}
            )
        ).status_code == 200

    async with new_client() as guest:
        first = await guest.get(endpoint, params={"q": " peTA "})
        assert first.status_code == 200, first.text
        assert first.headers["Cache-Control"] == "no-store"
        assert [item["id"] for item in first.json()["items"]] == ids[::-1][:12]
        assert first.json()["has_more"]
        second = (await guest.get(endpoint, params={"q": "PeTa", "page": 2})).json()
        assert [item["id"] for item in second["items"]] == ids[:1]
        assert not second["has_more"]
        result = second["items"][0]
        assert set(result) == {
            "id",
            "title",
            "summary",
            "sector",
            "creator_name",
            "institution_name",
            "content_locale",
            "saved_count",
            "pitching_investor_count",
            "supporting_investor_count",
            "portfolio_partnership_count",
            "tkt_level",
            "funding",
            "photo",
        }
        assert result["creator_name"] == "Hélène Putri %_/"
        assert result["saved_count"] == 1
        assert result["pitching_investor_count"] == 0
        assert result["supporting_investor_count"] == 0
        assert result["portfolio_partnership_count"] is None
        for q in ("HÉLÈNE", "peta 0", "%_/"):
            assert (await guest.get(endpoint, params={"q": q})).json() == second
        assert (await guest.get(endpoint, params={"q": "Rani"})).json() == {"items": [], "has_more": False}
        assert (await guest.get(endpoint, params={"q": "Nama rahasia"})).json()["items"] == []
        assert (await guest.get(endpoint)).json() == first.json()
        assert [item["id"] for item in (await guest.get("/api/v1/teasers/inventions")).json()] == ids[::-1][:3]
        assert (await _set(client, party, ids[0], creator_name="")).status_code == 200
        assert (await guest.get(endpoint, params={"q": "Hélène"})).json()["items"] == []
        assert (await _set(client, party, ids[0], enabled=False)).status_code == 200
        assert (await guest.get(endpoint, params={"q": "peta 0"})).json()["items"] == []
        assert (await guest.get(endpoint, params={"page": 0})).status_code == 422
        assert (await guest.get(endpoint, params={"q": "x" * 161})).status_code == 422
        assert (await guest.get(endpoint, params={"q": "\x00"})).status_code == 422


async def test_public_credits_follow_explicit_selection_and_revocation(
    inventor: tuple[AsyncClient, str],
    new_client: Callable[[], AsyncClient],
    published_invention: Callable[..., Awaitable[dict]],
) -> None:
    """Only chosen byline text is public; older clients preserve it and withdrawing the page erases it."""
    client, party = inventor
    invention = (await published_invention(client))["id"]
    endpoint = "/api/v1/teasers/inventions"
    async with new_client() as visitor:

        async def credits() -> tuple[str | None, str | None]:
            card = (await visitor.get(endpoint)).json()[0]
            detail = (await visitor.get(f"{endpoint}/{invention}")).json()
            assert (detail["creator_name"], detail["institution_name"]) == (
                card["creator_name"],
                card["institution_name"],
            )
            return card["creator_name"], card["institution_name"]

        assert (await _set(client, party, invention)).status_code == 200
        assert await credits() == (None, None)
        custom = await _set(client, party, invention, creator_name="  Rani dan Bima  ", institution_name="Bengkel Kota")
        assert custom.status_code == 200, custom.text
        assert custom.json()["public_page"]["creator_name"] == "Rani dan Bima"
        assert await credits() == ("Rani dan Bima", "Bengkel Kota")
        assert (await _set(client, party, invention, field_test="Uji coba baru")).status_code == 200
        assert await credits() == ("Rani dan Bima", "Bengkel Kota")
        assert (await _set(client, party, invention, institution_name="  ")).status_code == 200
        assert await credits() == ("Rani dan Bima", None)
        assert (await _set(client, party, invention, enabled=False)).status_code == 200
        assert (await visitor.get(endpoint)).json() == []
        assert (await _set(client, party, invention)).status_code == 200
        assert await credits() == (None, None)


async def test_card_funding_requires_the_exact_current_budget_and_owner_consent(
    inventor: tuple[AsyncClient, str],
    new_client: Callable[[], AsyncClient],
) -> None:
    """A public page discloses only the selected version; an edit, withdrawal or pause hides the amount."""
    client, party = inventor
    invention = await publish_invention(client, party, "F01")
    other = await publish_invention(client, party, "F02")
    content = {"acting_party_id": party, **SUPPORT_REQUESTS["F01"]}
    created = await client.post(
        "/api/v1/support-requests",
        json={"invention_id": invention, **content},
        headers={"Idempotency-Key": "funding-card-request"},
    )
    assert created.status_code == 201, created.text
    request = created.json()
    request_url = f"/api/v1/support-requests/{request['id']}"

    async def settings() -> dict:
        return (await client.get(f"/api/v1/inventions/{invention}")).json()["public_page"]

    assert (await settings())["funding_choices"] == []
    activated = await client.post(
        f"{request_url}/activate",
        json={"acting_party_id": party, "expected_version": request["version"]},
        headers={"Idempotency-Key": "funding-card-active"},
    )
    assert activated.status_code == 200, activated.text
    choice = (await settings())["funding_choices"][0]
    version_id = choice.pop("budget_id")
    assert choice == {
        "outcome": content["outcome"],
        "min": "20000.0000",
        "max": "30000.0000",
        "currency": "USD",
        "basis": content["budget"]["basis"],
        "period": content["budget"]["period"],
    }
    assert (await _set(client, party, other, funding_budget_id=version_id)).status_code == 404
    async with new_client() as visitor:

        async def funding() -> dict | None:
            cards = (await visitor.get("/api/v1/teasers/inventions")).json()
            return next(row["funding"] for row in cards if row["id"] == invention)

        async def public_pages_funding() -> dict | None:
            detail = (await visitor.get(f"/api/v1/teasers/inventions/{invention}")).json()
            catalogue = (await visitor.get("/api/v1/teasers/inventions/search")).json()
            card = next(row for row in catalogue["items"] if row["id"] == invention)
            assert card["funding"] == detail["funding"]
            return card["funding"]

        assert (await _set(client, party, invention)).status_code == 200
        assert await funding() is None
        picture = await _photo(client, party)
        assert (
            await _set(client, party, invention, photo=picture, photo_alt="Foto alat", funding_budget_id=version_id)
        ).status_code == 200
        assert await funding() == choice
        assert await public_pages_funding() is None  # existing homepage permission is unchanged
        assert (await _set(client, party, invention, show_funding_on_public_pages=True)).status_code == 200
        assert await public_pages_funding() == choice
        assert (await _set(client, party, invention)).status_code == 200  # older clients preserve the same selection
        assert await public_pages_funding() == choice
        assert (await _set(client, party, invention, show_funding_on_public_pages=False)).status_code == 200
        assert await funding() == choice
        assert await public_pages_funding() is None
        assert (await _set(client, party, invention, show_funding_on_public_pages=True)).status_code == 200
        assert (await _set(client, party, invention, funding_budget_id=None)).status_code == 200
        assert await funding() is None
        assert not (await settings())["show_funding_on_public_pages"]
        assert (await _set(client, party, invention, funding_budget_id=version_id)).status_code == 200
        assert await public_pages_funding() is None
        assert (await _set(client, party, invention, show_funding_on_public_pages=True)).status_code == 200
        edited = await client.put(
            request_url,
            json={**content, "expected_version": activated.json()["version"], "outcome": "Unannounced revision"},
            headers={"Idempotency-Key": "funding-card-edited"},
        )
        assert edited.status_code == 200, edited.text
        assert await funding() is None
        assert await public_pages_funding() is None
        assert (await _set(client, party, invention, funding_budget_id=version_id)).status_code == 404
        current = (await settings())["funding_choices"][0]["budget_id"]
        assert current != version_id
        assert (await _set(client, party, invention, funding_budget_id=current)).status_code == 200
        assert (await funding())["outcome"] == "Unannounced revision"
        assert await public_pages_funding() is None  # old consent never follows a replacement budget
        assert (await _set(client, party, invention, show_funding_on_public_pages=True)).status_code == 200
        assert (await public_pages_funding())["outcome"] == "Unannounced revision"
        paused = await client.post(
            f"{request_url}/pause",
            json={"acting_party_id": party, "expected_version": edited.json()["version"]},
            headers={"Idempotency-Key": "funding-card-paused"},
        )
        assert paused.status_code == 200, paused.text
        assert await funding() is None
        assert await public_pages_funding() is None
        assert (await settings())["funding_choices"] == []


async def test_the_homepage_counts_distinct_verified_accounts_with_current_saves(
    inventor: tuple[AsyncClient, str],
    new_client: Callable[[], AsyncClient],
    sign_up: Callable[..., Awaitable[dict]],
) -> None:
    """
    Condition:
    - One verified investor saves twice personally and once for an organization. Another user saves once.
    - Demo, suspended and unverified accounts have saved rows.

    Expected:
    - The guest sees only the aggregate of two eligible people and the total falls after a person removes their save.
    """
    client, party = inventor
    invention = await publish_invention(client, party, "F01")
    assert (await _set(client, party, invention)).status_code == 200
    async with get_session_factory()() as session, session.begin():
        await refresh_invention(session, UUID(invention))

    endpoint = "/api/v1/teasers/inventions"
    save_path = f"/api/v1/saved-items/INVENTION/{invention}"

    async with new_client() as visitor, new_client() as investor, new_client() as other:
        assert (await visitor.put(save_path, json={"acting_party_id": party})).status_code == 401
        first = await sign_up(investor, "first@example.com", persona="mitra")
        body = {"acting_party_id": first["active_party_id"]}
        assert (await investor.put(save_path, json=body)).status_code == 200
        assert (await investor.put(save_path, json=body)).status_code == 200

        organization = await investor.post(
            "/api/v1/organizations",
            json={"name": "Tim Investasi", "kind": "company"},
            headers={"Idempotency-Key": "homepage-save-count-organization"},
        )
        assert organization.status_code == 201, organization.text
        organization_party = organization.json()["party_id"]
        context = await investor.put("/api/v1/me/context", json={"party_id": organization_party})
        assert context.status_code == 200, context.text
        assert (await investor.put(save_path, json={"acting_party_id": organization_party})).status_code == 200

        second = await sign_up(other, "second@example.com", persona="mitra")
        other_body = {"acting_party_id": second["active_party_id"]}
        assert (await other.put(save_path, json=other_body)).status_code == 200

        for email, changes in [
            ("demo@example.com", {"kind": "demo"}),
            ("suspended@example.com", {"status": "suspended"}),
            ("unverified@example.com", {"email_verified_at": None}),
        ]:
            async with new_client() as excluded:
                me = await sign_up(excluded, email, persona="mitra")
                assert (
                    await excluded.put(save_path, json={"acting_party_id": me["active_party_id"]})
                ).status_code == 200
                async with get_session_factory()() as session, session.begin():
                    await session.execute(update(AccountRecord).where(AccountRecord.email == email).values(**changes))

        cards = await visitor.get(endpoint)
        assert cards.status_code == 200, cards.text
        assert cards.json()[0]["saved_count"] == 2
        assert first["active_party_id"] not in cards.text
        assert second["active_party_id"] not in cards.text
        assert (await other.request("DELETE", save_path, json=other_body)).status_code == 204
        assert (await visitor.get(endpoint)).json()[0]["saved_count"] == 1
        team_body = {"acting_party_id": organization_party}
        checked = {"invention_id": invention}
        assert (await investor.get("/api/v1/saved-items", params={**checked, **team_body})).json()[0][
            "subject_id"
        ] == invention
        assert (await investor.request("DELETE", save_path, json=team_body)).status_code == 204
        assert (await investor.get("/api/v1/saved-items", params={**checked, **team_body})).json() == []
        assert (await visitor.get(endpoint)).json()[0]["saved_count"] == 1
        assert (await investor.put("/api/v1/me/context", json={"party_id": body["acting_party_id"]})).status_code == 200
        assert (await investor.get("/api/v1/saved-items", params={**checked, **body})).json()[0][
            "subject_id"
        ] == invention
        assert (await investor.request("DELETE", save_path, json=body)).status_code == 204
        assert (await visitor.get(endpoint)).json()[0]["saved_count"] == 0


async def test_the_owner_publishes_a_page_with_a_clean_photo_and_investor_alerts_stay_off(
    inventor: tuple[AsyncClient, str], new_client: Callable[[], AsyncClient]
) -> None:
    """
    Condition:
    - Rani publishes ClearSpring, uploads a JPEG whose EXIF holds a location, and publishes the public page with the
      photo, a description and a field-test summary in Indonesian. The investor-alert switch stays off.

    Expected:
    - Signed out, the summary shows the field test, the photo's address and size (orientation 6 kept), and that
      following is on; the photo is served without the location and with safe headers; investor alerts still
      cannot see the invention; the owner's view echoes the choices.
    """
    client, party = inventor
    invention = await publish_invention(client, party, "F01")
    choice = await _photo(client, party)
    saved = await _set(
        client, party, invention, photo=choice, photo_alt="Prototipe di meja kerja", field_test=FIELD_TEST
    )
    assert saved.status_code == 200, saved.text

    async with new_client() as visitor:
        teaser = (await visitor.get(f"/api/v1/teasers/inventions/{invention}")).json()
        card = (await visitor.get("/api/v1/teasers/inventions")).json()[0]
        assert card["photo"] == teaser["photo"]
        photo = await visitor.get(card["photo"]["url"])
    async with get_session_factory()() as session:
        for_alerts = await SubscriptionService(session)._public(UUID(invention))  # noqa: SLF001 - the alert gate

    assert teaser["follow_enabled"] is True and teaser["field_test_summary"] == FIELD_TEST
    assert teaser["photo"] | {"url": None} == {
        "url": None,
        "alt": "Prototipe di meja kerja",
        "width": 640,
        "height": 480,
        "orientation": 6,
    }
    assert photo.status_code == 200 and photo.headers["content-type"] == "image/jpeg"
    assert SECRET not in photo.content
    assert photo.headers["x-content-type-options"] == "nosniff"
    assert "sandbox" in photo.headers["content-security-policy"]
    assert for_alerts is None
    page = saved.json()["public_page"]
    assert (page["enabled"], page["field_test"], page["photo"]["version"], page["content_locale"]) == (
        True,
        FIELD_TEST,
        choice["version"],
        "id",
    )


async def test_the_page_and_its_photo_disappear_when_switched_off_or_archived(
    inventor: tuple[AsyncClient, str], new_client: Callable[[], AsyncClient]
) -> None:
    """
    Condition:
    - A published page with a photo; the owner switches the page off, then on, then archives the invention.

    Expected:
    - Off or archived: the summary and photo are not found, and the invention disappears from the homepage.
    """
    client, party = inventor
    invention = await publish_invention(client, party, "F01")
    choice = await _photo(client, party)
    assert (await _set(client, party, invention, photo=choice, photo_alt="Foto")).status_code == 200
    async with new_client() as visitor:
        endpoint = "/api/v1/teasers/inventions"
        url = (await visitor.get(f"{endpoint}/{invention}")).json()["photo"]["url"]
        assert (await visitor.get(f"{endpoint}/search")).json()["items"][0]["photo"]["url"] == url
        assert [item["id"] for item in (await visitor.get(endpoint)).json()] == [invention]
        assert (await _set(client, party, invention, enabled=False, photo=choice, photo_alt="Foto")).status_code == 200
        assert (await visitor.get(endpoint)).json() == []
        off = [
            (await visitor.get(f"/api/v1/teasers/inventions/{invention}")).status_code,
            (await visitor.get(url)).status_code,
        ]
        assert (await _set(client, party, invention, photo=choice, photo_alt="Foto")).status_code == 200
        current = (await client.get(f"/api/v1/inventions/{invention}")).json()
        archived = await client.post(
            f"/api/v1/inventions/{invention}/archive",
            json={"acting_party_id": party, "expected_version": current["version"]},
            headers={"Idempotency-Key": "archive-public-page"},
        )
        assert archived.status_code in (200, 201), archived.text
        assert (await visitor.get(f"{endpoint}/search")).json()["items"] == []
        assert (await visitor.get(endpoint)).json() == []
        gone = [
            (await visitor.get(f"/api/v1/teasers/inventions/{invention}")).status_code,
            (await visitor.get(url)).status_code,
        ]

    assert off == [404, 404]
    assert gone == [404, 404]


async def test_a_photo_needs_a_description_and_must_be_the_owners_own_image(
    inventor: tuple[AsyncClient, str], new_client: Callable[[], AsyncClient], sign_up: Callable[..., Awaitable[dict]]
) -> None:
    """
    Condition:
    - Rani picks a photo without a description, then a PDF, then a file of another party.

    Expected:
    - ``VALIDATION_FAILED`` naming ``photo_alt``, then ``FILE_TYPE_UNSUPPORTED``, then ``FILE_NOT_AVAILABLE``; nothing
      is saved.
    """
    client, party = inventor
    invention = await publish_invention(client, party, "F01")
    choice = await _photo(client, party)
    pdf_version = await upload_document(client, party, "Laporan")
    pdf = next(item for item in (await client.get("/api/v1/documents")).json() if item["title"] == "Laporan")
    async with new_client() as other:
        stranger = await sign_up(other, "dewi@example.com", name="Dewi")
        other.headers["X-Acting-Party"] = stranger["active_party_id"]
        foreign = await _photo(other, stranger["active_party_id"])

    no_alt = await _set(client, party, invention, photo=choice)
    not_image = await _set(client, party, invention, photo={"document_id": pdf["id"], "version": 1}, photo_alt="x")
    not_mine = await _set(client, party, invention, photo=foreign, photo_alt="x")

    assert pdf_version
    assert (no_alt.status_code, no_alt.json()["error"]["code"]) == (422, "VALIDATION_FAILED")
    assert no_alt.json()["error"]["details"][0]["loc"] == ["body", "photo_alt"]
    assert not_image.json()["error"]["code"] == "FILE_TYPE_UNSUPPORTED"
    assert not_mine.json()["error"]["code"] == "FILE_NOT_AVAILABLE"
    assert (await client.get(f"/api/v1/inventions/{invention}")).json()["public_page"]["enabled"] is False
