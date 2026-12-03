# Quickstart & Validation Guide: WhatsApp AI Assistant Milestone (`069`–`073`)

**Date**: 2026-12-03 | **Specs**: [069](spec.md) · [070](../070-whatsapp-agent-guardrails/spec.md) · [071](../071-whatsapp-onboarding-subscriptions/spec.md) · [072](../072-whatsapp-investor-concierge/spec.md) · [073](../073-whatsapp-extensible-capabilities/spec.md)

This guide covers offline CI/local verification and interactive local Docker gateway smoke testing across the five-spec WhatsApp AI Assistant rollout (`069`–`073`).

## 1. Prerequisites

- Python 3.13 + `uv` (`applications/generic/temuriset/applications/temuriset-api/`)
- Docker Engine + Docker Compose (PostgreSQL 17 and optional WAHA WhatsApp Gateway container)
- Dedicated test WhatsApp phone number **only** for Scenario 3 (live gateway pairing); Scenarios 1 and 2 run completely offline with zero external traffic.

## 2. Scenario 1 — Default-Off & Zero-Egress Automated Verification (CI & Local)

Each slice ships with loopback doubles (`loopback-gateway` in `069`, `loopback-llm` in `070`, synthetic local MCP server in `073`) so every slice runs cleanly offline:

```bash
cd applications/generic/temuriset/applications/temuriset-api

# Start local PostgreSQL 17 and apply expand-only migrations (0035..0037 as each slice lands)
make run-dependencies
make migrate

# Run WhatsApp unit & failure-path privacy tests
uv run pytest tests/unit/whatsapp/ -v

# Run isolation + WhatsApp loopback integration tests
uv run pytest tests/integration/test_isolation.py tests/integration/whatsapp/ -v

# Full API gate (ruff, >= 80% coverage, unit + integration) & OpenAPI diff
make check
make openapi && git diff --exit-code ../../contracts/openapi.json
```

## 3. Scenario 2 — Documentation & Migration Compatibility Checks

```bash
# From repository root (pertanian/)
python3 applications/generic/temuriset/docs/roadmap/check_traceability.py

# Verify expand-only migrations 0035 (069), 0036 (070), 0037 (071)
cd applications/generic/temuriset/applications/temuriset-api
uv run alembic check
```

## 4. Scenario 3 — Local Interactive Smoke Test with Dockerized WAHA Gateway

Use a **dedicated test WhatsApp number** and restricted `WHATSAPP_ACCESS_MODE=allowlist`.

### Step 1: Configure local development `.env` (never commit secrets)

```dotenv
# Slice 069 — Gateway Foundation
WHATSAPP_ADAPTER=http-gateway
WHATSAPP_GATEWAY_PROVIDER=waha
WHATSAPP_GATEWAY_URL=http://127.0.0.1:3005
WHATSAPP_GATEWAY_SESSION=default
WHATSAPP_GATEWAY_API_KEY=<local-gateway-api-key>
WHATSAPP_WEBHOOK_SECRET=<random-32-plus-char-secret>
WHATSAPP_ENVELOPE_KEY=<generated-fernet-key>
WHATSAPP_ACCESS_MODE=allowlist
WHATSAPP_DEBOUNCE_SECONDS=2

# Slice 070 — Agent Orchestrator, Scope & Token Guardrails
LLM_ADAPTER=openai-compatible
LLM_API_BASE_URL=<provider-endpoint>
LLM_API_KEY=<provider-api-key>
LLM_MODEL_ID=<model-id>
LLM_MAX_OUTPUT_TOKENS=450
LLM_TIMEOUT_SECONDS=15
WHATSAPP_MAX_AGENT_STEPS=4
WHATSAPP_MAX_INPUT_CHARS=1000
WHATSAPP_HISTORY_MAX_TURNS=6
WHATSAPP_MAX_TURNS_PER_HOUR=20
WHATSAPP_MAX_TURNS_PER_DAY=60
WHATSAPP_MAX_TOKENS_PER_CONVERSATION_DAY=25000
WHATSAPP_MAX_TOKENS_GLOBAL_DAY=500000
WHATSAPP_OFF_TOPIC_MAX_STREAK=3
WHATSAPP_OFF_TOPIC_COOLDOWN_SECONDS=900
```

### Step 2: Start Postgres, WAHA Gateway, API, and Worker

```bash
cd applications/generic/temuriset/applications/temuriset-api
docker compose -f dev-compose.yml --profile whatsapp up -d
# Pair test WhatsApp number via WAHA QR screen; point webhook to:
# http://host.docker.internal:8020/api/v1/whatsapp/webhook (HMAC enabled with WHATSAPP_WEBHOOK_SECRET)
make run     # Terminal 1
make worker  # Terminal 2
```

### Step 3: Slice-by-slice smoke checks

1. **069 (Foundation)**: Register test E.164 number via `POST /api/v1/whatsapp/allowlist`, verify `GET /api/v1/whatsapp/status` shows `gateway_reachable: true` with zero secrets, send 2 rapid bubbles + 1 voice note and verify coalescing and text-only notice.
2. **070 (Guardrails)**: Send an off-topic coding prompt → concise decline with zero tools; repeat 3× → zero-LLM 15-min cooldown; send > `1,000` chars → `llm_calls = 0`; check `daily_usage` in `GET /api/v1/whatsapp/status`.
3. **071 (Onboarding & Alerts)**: Message `"Halo, saya mau langganan update produk TemuRiset"` → verify guest vs. registered explanation → link via 6-digit email OTP from `mailbox_messages` (no password) → publish matching demo innovation with `investor_digest = true` → receive 1 targeted alert → send `"STOP"` verifying `llm_calls = 0` and immediate suppression.
4. **072 (Concierge)**: Ask `"Kelengkapan TKT-nya gimana?"`, `"Ada dokumen apa aja?"` (with and without active grant), and `"Jadwalin pitching Kamis jam 10 atau Jumat jam 14 WIB"` → verify explicit `"YA"` confirmation gate and race-safe booking.
5. **073 (Extensibility)**: Trigger `read_skill`, one allowlisted script, and one synthetic MCP tool verifying allowlist, timeout, output cap, and confirmation default on mutating MCP tools.
