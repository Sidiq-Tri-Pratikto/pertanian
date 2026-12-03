"""Password registration, password sign-in, throttling, and privacy protection (specs 065-066)."""

import asyncio
from datetime import timedelta
import re

import pytest
from httpx import AsyncClient
from pydantic import SecretStr
from sqlalchemy import select

from app.core import clock
from app.core.database import get_session_factory
from app.identity.repository.sqlalchemy.models import AccountRecord, EmailCodeRecord
from app.identity.service.passwords import password_matches

pytestmark = [pytest.mark.integration, pytest.mark.usefixtures("clean_tables")]

EMAIL = "rani@example.test"
PASSWORD = "  kunci contoh rahasia  "
SIGNUP = {
    "email": EMAIL,
    "purpose": "sign_up",
    "display_name": "Rani",
    "locale": "id",
    "time_zone": "Europe/London",
    "persona": "inovator",
}


async def _latest_code(client: AsyncClient, email: str) -> str:
    messages = (await client.get("/api/v1/dev/mailbox", params={"email": email})).json()
    match = re.search(r"\b(\d{6})\b", messages[0]["body"])
    assert match is not None
    return match.group(1)


async def verify(client: AsyncClient, code: str, email: str = EMAIL):
    return await client.post("/api/v1/auth/verify", json={"email": email, "code": code})


async def login(client: AsyncClient, email: str = EMAIL, password: str = PASSWORD):
    return await client.post("/api/v1/auth/password", json={"email": email, "password": password})


async def test_password_registration_resends_only_within_same_browser(client, new_client) -> None:
    first = await client.post("/api/v1/auth/code", json={**SIGNUP, "password": PASSWORD})
    assert first.status_code == 202 and "HttpOnly" in first.headers["set-cookie"]
    first_code = await _latest_code(client, EMAIL)
    async with get_session_factory()() as session:
        challenge = (await session.scalars(select(EmailCodeRecord))).one()
        digest = challenge.pending_password_hash
        assert digest and digest.startswith("scrypt-") and PASSWORD not in str(challenge.profile)
        assert await session.scalar(select(AccountRecord.id)) is None
    async with new_client() as other:
        assert (await verify(other, first_code)).json()["error"]["code"] == "CODE_EXPIRED"
        # A resend from a different browser cannot transfer the pending verifier to its own challenge.
        assert (await other.post("/api/v1/auth/code", json={**SIGNUP, "resend": True})).status_code == 202
        assert (await _latest_code(other, EMAIL)) == first_code
    await client.post("/api/v1/auth/code", json={"email": EMAIL, "purpose": "sign_up", "resend": True})
    second_code = await _latest_code(client, EMAIL)
    confirmed = await verify(client, second_code)
    assert confirmed.status_code == 200
    assert confirmed.json()["account"]["display_name"] == "Rani"
    assert confirmed.json()["account"]["time_zone"] == "Europe/London"
    assert not client.cookies.get("tr_password_signup")
    async with get_session_factory()() as session:
        stored = (await session.scalars(select(AccountRecord.password_hash))).one()
        assert stored == digest
        assert await password_matches(SecretStr(PASSWORD), stored)
        assert not await password_matches(SecretStr(PASSWORD.strip()), stored)
        assert all(v is None for v in await session.scalars(select(EmailCodeRecord.pending_password_hash)))
    async with new_client() as other:
        bad = await login(other, password=PASSWORD.strip())
        assert bad.status_code == 401
        ok = await login(other, email="  RANI@example.test ")
        assert ok.status_code == 200 and "HttpOnly" in ok.headers["set-cookie"]
        assert ok.json() == confirmed.json()
        assert (await other.get("/api/v1/me")).json() == confirmed.json()


async def test_existing_email_cannot_replace_password_and_duplicate_names_allowed(client, new_client, sign_up) -> None:
    await client.post("/api/v1/auth/code", json={**SIGNUP, "password": PASSWORD})
    assert (await verify(client, await _latest_code(client, EMAIL))).status_code == 200
    async with get_session_factory()() as session:
        original_hash = (await session.scalars(select(AccountRecord.password_hash))).one()
    async with new_client() as other:
        changed = "different sample password"
        assert (await other.post("/api/v1/auth/code", json={**SIGNUP, "password": changed})).status_code == 202
        assert (await verify(other, await _latest_code(other, EMAIL))).status_code == 200
        async with get_session_factory()() as session:
            current = (
                await session.scalars(select(AccountRecord.password_hash).where(AccountRecord.email == EMAIL))
            ).one()
            assert current == original_hash
        assert (await login(other, password=changed)).status_code == 401
        assert (await login(other)).status_code == 200
    # Another person may reuse the same display name with a distinct email.
    async with new_client() as second:
        second_email = "rani.second@example.test"
        res = await second.post("/api/v1/auth/code", json={**SIGNUP, "email": second_email, "password": PASSWORD})
        assert res.status_code == 202
        verified = await verify(second, await _latest_code(second, second_email), email=second_email)
        assert verified.status_code == 200
        assert verified.json()["account"]["display_name"] == "Rani"
    # Legacy email-code-only accounts continue working without a password.
    async with new_client() as legacy:
        await sign_up(legacy, "old@example.test")
        assert (await login(legacy, "old@example.test")).status_code == 401
        assert (
            await legacy.post("/api/v1/auth/code", json={"email": "old@example.test", "purpose": "sign_in"})
        ).status_code == 202
        result = await legacy.post(
            "/api/v1/auth/verify",
            json={"email": "old@example.test", "code": await _latest_code(legacy, "old@example.test")},
        )
        assert result.status_code == 200


async def test_password_attempts_are_rate_limited_for_unknown_emails_under_concurrency(client) -> None:
    results = await asyncio.gather(*(login(client) for _ in range(7)))
    assert sorted(r.status_code for r in results) == [401] * 5 + [429] * 2
    assert all(r.json()["error"]["code"] in {"INVALID_CREDENTIALS", "RATE_LIMITED"} for r in results)
    with clock.frozen(clock.now() + timedelta(minutes=16)):
        assert (await login(client)).status_code == 401


async def test_password_validation_does_not_echo_secrets_or_allow_it_on_resend(client) -> None:
    answers = [
        await client.post("/api/v1/auth/code", json={**SIGNUP, "password": "x"}),
        await client.post("/api/v1/auth/code", json={**SIGNUP, "resend": True, "password": PASSWORD}),
        await client.post("/api/v1/auth/code", json={**SIGNUP, "purpose": "sign_in", "password": PASSWORD}),
    ]
    invalid_unicode = await client.post(
        "/api/v1/auth/password",
        content=r'{"email":"rani@example.test","password":"\ud800"}',
        headers={"Content-Type": "application/json"},
    )
    assert invalid_unicode.status_code == 422
    assert all(response.status_code == 422 for response in answers)
    assert all(PASSWORD not in response.text for response in answers)
