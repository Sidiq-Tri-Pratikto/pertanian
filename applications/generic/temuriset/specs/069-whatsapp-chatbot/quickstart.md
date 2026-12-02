# Quickstart & Validation Guide: WhatsApp AI Assistant (`069-whatsapp-chatbot`)

**Branch**: `069-whatsapp-chatbot` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md) | **Plan**: [plan.md](plan.md)

This guide covers end-to-end validation paths for the decoupled Dockerized WhatsApp Gateway + TemuRiset Python FastAPI backend (`app/whatsapp/`). Refer to [contracts/whatsapp-api.yaml](contracts/whatsapp-api.yaml), [contracts/ports-and-tools.md](contracts/ports-and-tools.md), and [data-model.md](data-model.md) for full schemas.

---

## 1. Prerequisites

- Python 3.13 + `uv` (installed in `applications/generic/temuriset/applications/temuriset-api/`)
- Docker Engine + Docker Compose (PostgreSQL 17 and optional WhatsApp Gateway container)
- Dedicated WhatsApp phone number **only** if running Scenario 3 (live gateway pairing); Scenarios 1 and 2 run completely offline with zero external traffic.

---

## 2. Scenario 1 — Default-Off & Zero-Egress Automated Verification (CI & Local)

Verify that the default configuration keeps WhatsApp disabled and all unit, integration, isolation, and failure-path tests pass using local loopback doubles (`loopback-gateway`, `loopback-llm`, and a local synthetic MCP server).

```bash
cd applications/generic/temuriset/applications/temuriset-api

# 1. Start local PostgreSQL 17 on port 5442 and run expand-only migrations
make run-dependencies
make migrate

# 2. Run WhatsApp unit & failure-path privacy tests (no Docker needed)
uv run pytest tests/unit/whatsapp/ -v

# 3. Run full integration suite including test_isolation.py and loopback E2E
uv run pytest tests/integration/test_isolation.py tests/integration/test_whatsapp_e2e_loopback.py -v

# 4. Run full repository check (lint, format, tests, >= 80% coverage) & OpenAPI contract diff
make check
make openapi && git diff --exit-code ../../contracts/openapi.json
```

**Expected outcomes**:
- Default startup (`WHATSAPP_ADAPTER=off`, `LLM_ADAPTER=off`) succeeds with zero WhatsApp/LLM secrets configured and returns `403 CAPABILITY_UNAVAILABLE` on webhook calls.
- `test_isolation.py` confirms all `/api/v1/whatsapp/*` operator endpoints enforce operator authorization (`401`/`403`/`404`).
- `test_whatsapp_e2e_loopback.py` proves all five User Stories against real PostgreSQL + `app.worker`:
  1. Guest vs. registered investor onboarding (including 6-digit email verification from `mailbox_messages`, no passwords in chat).
  2. Proactive targeted alerts on `invention.published` / `invention.update_published` with deduplication, 3/24h cap, live visibility recheck, and `STOP` opt-out.
  3. TKT completeness (`null` → `"Belum ditentukan"`), document grant enforcement (granted metadata + web link vs. guest/ungranted refusal), approved script execution, on-demand skill loading (`read_skill`), and synthetic MCP tool invocation.
  4. Race-safe pitching meeting proposal and slot acceptance with explicit confirmation pause, `Idempotency-Key` replay safety, and `BOOKING_CONFLICT` recovery.
  5. Failure-path & privacy assertions (injected fake secrets and phone JIDs never appear in replies, API responses, or recorded failure diagnostics).

---

## 3. Scenario 2 — Documentation & Migration Compatibility Checks

```bash
# From repository root (pertanian/)
python3 applications/generic/temuriset/docs/roadmap/check_traceability.py
```

When implementation migration `0033_whatsapp_chatbot.py` is present, verify zero drift and expand-only compatibility:

```bash
cd applications/generic/temuriset/applications/temuriset-api
uv run alembic check
```

---

## 4. Scenario 3 — Local Interactive Smoke Test with Dockerized WhatsApp Gateway (WAHA / OpenWA)

Use a **dedicated test WhatsApp number** (never a primary personal number) and restricted `WHATSAPP_ACCESS_MODE=allowlist`.

### Step 1: Configure local development `.env` (never commit secrets)

Generate a dedicated Fernet key (`WHATSAPP_ENVELOPE_KEY`) distinct from email/calendar keys, a 32+ character `WHATSAPP_WEBHOOK_SECRET`, and configure the Docker gateway and LLM API credentials in `applications/temuriset-api/.env`:

```dotenv
WHATSAPP_ADAPTER=http-gateway
WHATSAPP_GATEWAY_PROVIDER=waha
WHATSAPP_GATEWAY_URL=http://127.0.0.1:3005
WHATSAPP_GATEWAY_SESSION=default
WHATSAPP_GATEWAY_API_KEY=<local-gateway-api-key>
WHATSAPP_WEBHOOK_SECRET=<random-32-plus-char-secret>
WHATSAPP_ENVELOPE_KEY=<generated-fernet-key>
WHATSAPP_ACCESS_MODE=allowlist
WHATSAPP_DEBOUNCE_SECONDS=2
WHATSAPP_MAX_AGENT_STEPS=4
WHATSAPP_MAX_INPUT_CHARS=1000
WHATSAPP_HISTORY_MAX_TURNS=6
WHATSAPP_MAX_TURNS_PER_HOUR=20
WHATSAPP_MAX_TURNS_PER_DAY=60
WHATSAPP_MAX_TOKENS_PER_CONVERSATION_DAY=25000
WHATSAPP_MAX_TOKENS_GLOBAL_DAY=500000
WHATSAPP_OFF_TOPIC_MAX_STREAK=3
WHATSAPP_OFF_TOPIC_COOLDOWN_SECONDS=900

LLM_ADAPTER=openai-compatible
LLM_API_BASE_URL=<provider-endpoint>
LLM_API_KEY=<provider-api-key>
LLM_MODEL_ID=<model-id>
LLM_MAX_OUTPUT_TOKENS=450
LLM_TIMEOUT_SECONDS=15
```

### Step 2: Start PostgreSQL, WhatsApp Gateway container, API, and Worker

```bash
cd applications/generic/temuriset/applications/temuriset-api

# Start Postgres + optional WAHA WhatsApp gateway profile
docker compose -f dev-compose.yml --profile whatsapp up -d

# Pair the dedicated test WhatsApp number via WAHA's local QR screen and point
# its webhook URL to http://host.docker.internal:8020/api/v1/whatsapp/webhook
# with HMAC signing enabled using WHATSAPP_WEBHOOK_SECRET.

# Terminal 1: FastAPI server
make run

# Terminal 2: Background worker (turn processing + proactive investor alerts)
make worker
```

### Step 3: Register your test number on the allowlist and run smoke flows

1. Sign in as a TemuRiset operator and call `POST /api/v1/whatsapp/allowlist` with your test WhatsApp E.164 number and `Idempotency-Key`.
2. **Verify status**: Call `GET /api/v1/whatsapp/status` → confirm `gateway_reachable: true`, registered domain tool/skill/script/MCP counts, and zero exposed secrets.
3. **Flow 1 (Onboarding & Subscription)**:
   - Message `"Halo, saya mau langganan update produk TemuRiset"` from the allowlisted WhatsApp number.
   - Verify the bot explains the guest (public updates only) vs. registered investor account (documents, detailed TKT updates, pitching scheduling) choice.
   - Test choosing registration: provide name + email, read the 6-digit verification code from `mailbox_messages` (dev mailbox), reply with the code, confirm account link succeeds, and set sector/stage preferences.
4. **Flow 2 (Proactive Update → TKT & Documents Q&A → Pitching Scheduling)**:
   - Publish or toggle `investor_digest = true` on a matching demo innovation → verify one personalized WhatsApp alert arrives stating the match reason.
   - Reply `"Kelengkapan TKT-nya gimana?"` → verify declared TKT level, note, and evidence presence (or `"Belum ditentukan"` if undeclared).
   - Reply `"Ada dokumen apa aja yang bisa saya lihat?"` → verify strict grant enforcement (authenticated web link if granted; safe public summary + pitch guidance if not granted).
   - On an approved pitch, reply `"Jadwalin pitching Kamis jam 10 atau Jumat jam 14 WIB"` → verify the bot summarizes slots in WIB and waits for explicit `"YA"` confirmation before creating the race-safe proposal in `SchedulingService`.
5. **Scope & token-limit checks**:
   - Send an off-topic prompt (e.g., `"Tolong buatkan kode sorting Python"` or `"Buatkan puisi tentang hujan"`) → verify the bot invokes no tools and replies concisely declining off-topic requests while listing supported TemuRiset topics; repeating 3 consecutive off-topic prompts triggers the zero-LLM cooldown.
   - Send a paste message exceeding `1,000` characters → verify polite shorten-message refusal with `llm_calls = 0` in `whatsapp_turn_usage`.
   - Call `GET /api/v1/whatsapp/status` → verify `daily_usage` shows updated token spend, zero-token fast-path count, and off-topic refusal count.
6. **Opt-out check (zero-LLM fast path)**: Reply `"STOP"` → verify immediate unsubscription (`llm_calls = 0`) and zero subsequent proactive updates, even if daily token quota is exhausted.
