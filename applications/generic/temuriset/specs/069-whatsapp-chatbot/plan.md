# Implementation Plan: WhatsApp AI Assistant for TemuRiset Investors

**Branch**: `069-whatsapp-chatbot` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)
**Input**: Feature specification from `/specs/069-whatsapp-chatbot/spec.md`

## Summary

Add a gated WhatsApp AI Assistant to TemuRiset following **Option B (Decoupled Dockerized WhatsApp Gateway via Webhook + REST API + Python Backend)** inside `applications/temuriset-api/app/whatsapp/`. An isolated open-source WhatsApp Web gateway container (**WAHA** primary, **OpenWA Easy API** compatible via `WhatsAppGatewayPort`) forwards inbound WhatsApp messages over an HMAC-authenticated webhook to FastAPI, which acknowledges quickly (`202 Accepted`) and hands debounced, serialized turn execution and proactive opted-in investor alerts to TemuRiset's existing PostgreSQL-backed `python -m app.worker`.

Inside the worker, a zero-token **Fast-Path & Scope/Budget Guard** (`ScopeGuardService` + `UsageService`) first handles deterministic commands (`STOP`, active `YA`/`BATAL` confirmations, 6-digit verification codes), rejects oversized inputs, and enforces hourly/daily turn limits, per-conversation and global daily token budgets, and off-topic cooldowns before any LLM call occurs. Eligible turns enter a provider-neutral bounded async **Agent Orchestrator** (`AgentService`) equipped with tier-pruned capabilities from four unified sources: (1) **native TemuRiset domain tools** (guest vs. registered onboarding with passwordless 6-digit email verification, public discovery, TKT readiness completeness, permission-checked document availability, and race-safe pitching meeting scheduling), (2) **explicitly allowlisted Python scripts**, (3) **progressive-disclosure Markdown skills (`SKILL.md`)**, and (4) **external MCP servers** via the official `mcp` Python SDK. Knowledge Base / RAG support is intentionally deferred, with a clean tool/MCP extension seam preserved.

## Technical Context

**Language/Version**: Python 3.13 (`>=3.13,<3.14`, matching `applications/temuriset-api/pyproject.toml`)
**Primary Dependencies**: Existing `fastapi`, `sqlalchemy[asyncio]`, `asyncpg`, `alembic`, `httpx`, `pydantic-settings`, `cryptography`; **1 new justified dependency**: `mcp` (official Python Model Context Protocol SDK)
**External Sidecar Service (Optional Docker Profile)**: Open-source WhatsApp Gateway container via Docker Compose (`devlikeapro/waha` primary profile, swappable with `@open-wa/wa-automate` Easy API via `WhatsAppGatewayPort`)
**Storage**: Existing PostgreSQL 17 (`temuriset-api`), expand-only Alembic migration (`0033_whatsapp_chatbot.py`, 9 new `whatsapp_*` tables, zero changes to existing tables); Fernet envelope encryption for JIDs and message bodies via `app/core/secret_envelope.py`
**Testing**: `pytest`, `pytest-asyncio`, `pytest-cov` (≥ 80% coverage gate), `ruff`, loopback contract doubles (`loopback-gateway`, `loopback-llm`, local test MCP server), `tests/integration/test_isolation.py` route registration, and failure-path privacy tests with injected fake secrets
**Target Platform**: Linux Docker containers (`temuriset-api` API + worker + isolated WA gateway container)
**Project Type**: Feature module (`app/whatsapp/`) inside existing FastAPI modular monolith (`applications/temuriset-api/`)
**Performance Goals**: Webhook ack `< 500 ms` p95; single-step conversational turn `< 10 s` p95 under healthy LLM/gateway; bounded per-step timeout (`15 s` LLM, `10 s` tool/script/MCP, `45 s` total turn cap); max `4` reasoning steps per turn
**Token & Scope Guardrails**: Max `1,000` input chars/turn; rolling history cap (`6` turns / `~2,000` history tokens); `max_tokens=450` per LLM call; compact tool outputs (`2–4 KiB` domain, `4–8 KiB` scripts/MCP); auth-tier tool schema pruning; zero-LLM fast paths; per-chat caps (`20` turns/hr, `60` turns/day, `25,000` tokens/day); global circuit breaker (`500,000` tokens/day); strict TemuRiset-only topic guardrail with 15-minute cooldown after `3` consecutive off-topic refusals
**Constraints**: Stateless API & worker instances; all I/O non-blocking (`await`, `asyncio.create_subprocess_exec`); zero Redis/message broker; default-off (`WHATSAPP_ADAPTER=off`, `LLM_ADAPTER=off`); non-root containers; Trivy HIGH/CRITICAL clean
**Scale/Scope**: Pilot & early-production opted-in investor audience (tens to low thousands of subscribers), max 3 proactive direct alerts per subscriber per 24 hours, paced outbound gateway delivery (`1.5 s` default interval)

## Architecture Overview

```mermaid
flowchart LR
    WAUser["WhatsApp Investor<br/>(Guest or Registered)"] <-->|"WhatsApp Web"| Gateway["Docker WA Gateway<br/>(WAHA / OpenWA Easy API)<br/>isolated container"]
    Gateway -->|"POST /api/v1/whatsapp/webhook<br/>HMAC-SHA256"| API["temuriset-api<br/>FastAPI (app/whatsapp/router.py)"]
    API -->|"dedup + debounce job<br/>202 Accepted"| PG[("PostgreSQL 17<br/>whatsapp_* + jobs + outbox")]
    Worker["temuriset-api worker<br/>python -m app.worker"] <-->|"FOR UPDATE SKIP LOCKED<br/>per-chat lock"| PG
    Worker -->|"REST API: typing & sendText"| Gateway
    Worker --> Guard["Zero-LLM Fast Paths<br/>& Scope/Token Budget Guard"]
    Guard -->|"in-scope + within quota"| LLM["LlmClientPort (httpx)<br/>max_steps=4, max_tokens=450"]
    Guard -->|"STOP / YA / OTP / Quota / Cooldown<br/>(0 LLM tokens)"| Gateway
    LLM -->|"Domain Tools (tier-pruned)<br/>(policy.require)"| Domain["TemuRiset Services<br/>identity, portfolio, documents,<br/>discovery, subscriptions, pitches, scheduling"]
    LLM -->|"ScriptRunnerPort<br/>(allowlist, shell=False)"| Scripts["Approved Python Scripts"]
    LLM -->|"SkillLoaderPort<br/>(progressive disclosure)"| Skills["skills/*/SKILL.md"]
    LLM <-->|"McpClientPort<br/>(official mcp SDK)"| MCP["External MCP Servers<br/>(+ Future KB MCP Seam)"]
```

## Constitution Check

*GATE: Evaluated before Phase 0 research and re-checked post Phase 1 design.*

| Principle / Standard | Compliance Check | Status |
|---|---|---|
| **1. Simple designs (KISS/YAGNI)** | Reuses existing `temuriset-api` monolith, Postgres `jobs`/`outbox_events`, `app.worker`, `httpx`, and `secret_envelope.py`. No Redis, no extra Python microservice, KB cleanly deferred. | PASS |
| **2. Test-first reliability** | Loopback doubles (`loopback-gateway`, `loopback-llm`, synthetic MCP server) enable full unit + integration + failure-path tests in CI with zero external network traffic. | PASS |
| **3. Smallest justified diff** | Isolated under `app/whatsapp/`, one expand-only migration, manifest/settings wiring, optional Docker Compose profile, and spec docs. | PASS |
| **4. Evidence over assertion** | Validation plan specifies exact `make check`, `check_traceability.py`, isolation tests, and failure-path verification commands. | PASS |
| **5. No secrets in tracked files** | All keys (`WHATSAPP_WEBHOOK_SECRET`, `WHATSAPP_GATEWAY_API_KEY`, `WHATSAPP_ENVELOPE_KEY`, `LLM_API_KEY`, MCP bearer tokens) live in `SecretStr` env settings; `.env.example` holds safe defaults only; startup refuses secrets in manifest/composition. | PASS |
| **6. Deny by default** | Webhook requires HMAC signature; restricted allowlist default; registered tools resolve live `Principal` and enforce `app/access/service/policy.py` (`NOT_FOUND` / `FORBIDDEN`); all operator routes registered in `tests/integration/test_isolation.py`. | PASS |
| **7. Unknown is never zero or failure** | TKT readiness tool returns `"Belum ditentukan"` / `null` when undeclared; never `0` or error. | PASS |
| **8. Money keeps its meaning** | Public funding summaries read formatted currency/subject/basis/period strings from `PortfolioService`; never converted, summed, or valued. | PASS |
| **9. Deliberate disclosure** | Private documents never leave the API gateway as raw WhatsApp media; granted docs return metadata + authenticated web link with non-recallable-copy notice; guests/ungranted investors see public metadata only. | PASS |
| **10. Same version, both parties** | Pitching scheduling runs strictly through `SchedulingService` on approved pitches; never bypasses pitch approval or partnership dual-confirmation rules. | PASS |
| **11. Retries never duplicate** | Inbound webhook deduplicates on `(gateway_session, external_message_id)`; outbound alerts deduplicate on `(subscription_id, invention_id, event_key)`; mutating confirmations carry deterministic `Idempotency-Key` and `expected_version`. | PASS |
| **12. One authority** | All domain rules stay in existing TemuRiset services (`identity`, `portfolio`, `documents`, `discovery`, `subscriptions`, `pitches`, `scheduling`). | PASS |
| **13. Natural Indonesian interface** | WhatsApp replies default to natural Indonesian, adapt to English when user writes English, never translate creator-authored text; all specs, code, and docs are English. | PASS |
| **Error Handling (EH-01..EH-13)** | Dedicated `APP-WHATSAPP-*` / `APP-LLM-*` / `APP-MCP-*` / `APP-SCRIPT-*` codes in `codes.py`, mapped in `public.py`, one resolver per external integration, `sanitize.py` extended for phone/JID redaction, single recorded failure per terminal error, calm two-clause fallback replies. | PASS |
| **Statelessness & Async I/O** | Zero in-memory conversation state or locks; Postgres row locks + `jobs` coordinate across instances; `httpx.AsyncClient` and `asyncio.create_subprocess_exec` everywhere. | PASS |
| **Migrations & Compatibility** | Expand-only migration creating new `whatsapp_*` tables only; passes `temuriset-migration-compat.yml`. | PASS |

## Project Structure

### Documentation (this feature)

```text
applications/generic/temuriset/specs/069-whatsapp-chatbot/
├── spec.md                         # Feature specification (technology-agnostic)
├── plan.md                         # This implementation plan
├── research.md                     # Phase 0 architectural decisions & trade-offs
├── data-model.md                   # Phase 1 PostgreSQL schema & state machines
├── quickstart.md                   # Phase 1 end-to-end validation & runbook guide
├── checklists/
│   └── requirements.md             # Spec quality validation checklist
└── contracts/
    ├── whatsapp-api.yaml           # OpenAPI 3.1 webhook & operator API contract
    └── ports-and-tools.md          # Port interfaces, gateway normalization, & tool schemas
```

### Source Code (target implementation layout)

```text
applications/generic/temuriset/
├── applications/temuriset-api/
│   ├── dev-compose.yml                                 # Add optional `whatsapp` profile (WAHA gateway)
│   ├── .env.example                                    # Add safe default WHATSAPP_* / LLM_* / MCP_* env vars
│   ├── pyproject.toml                                  # Add `mcp` dependency + `uv.lock`
│   ├── migrations/versions/
│   │   └── 0033_whatsapp_chatbot.py                    # Expand-only migration (9 whatsapp_* tables)
│   ├── app/
│   │   ├── main.py                                     # Register whatsapp_router under /api/v1
│   │   ├── core/
│   │   │   ├── settings.py                             # Validated WhatsApp, LLM, Quota, Scope, Script, Skill, MCP settings
│   │   │   └── errors/
│   │   │       ├── codes.py                            # Register APP_WHATSAPP_*, APP_LLM_*, APP_MCP_*, APP_SCRIPT_*
│   │   │       ├── public.py                           # Map internal codes to public envelope + ID/EN messages
│   │   │       └── sanitize.py                         # Add phone/JID/webhook_secret redaction markers
│   │   ├── capabilities/service/
│   │   │   ├── configuration.py                        # Startup validation for WhatsApp/LLM/MCP adapters, quotas & keys
│   │   │   └── service.py                              # Expose `whatsapp-chatbot` adapter status in manifest
│   │   ├── worker/
│   │   │   └── __main__.py                             # Register whatsapp consumers & job handlers
│   │   └── whatsapp/                                   # New feature module (Rule 005)
│   │       ├── __init__.py
│   │       ├── router.py                               # Webhook POST + operator status/allowlist/announcement routes
│   │       ├── model/
│   │       │   ├── models.py                           # Pydantic domain models (Conversation, Link, Subscription, Usage...)
│   │       │   └── schema.py                           # HTTP request/response & webhook payload schemas
│   │       ├── repository/
│   │       │   ├── base_repository.py                  # Abstract WhatsAppRepository interface
│   │       │   └── sqlalchemy/
│   │       │       ├── models.py                       # ORM *Record models for 9 whatsapp_* tables
│   │       │       └── repository.py                   # SqlAlchemyWhatsAppRepository (flush only, no commit)
│   │       ├── service/
│   │       │   ├── webhook_service.py                  # HMAC verification, access-mode check, dedup, debounce enqueue
│   │       │   ├── scope_guard.py                      # Zero-LLM fast paths (STOP/YA/OTP), input cap, pre-LLM scope & cooldown
│   │       │   ├── usage_service.py                    # Per-conversation & global hourly/daily turn & token quota enforcement
│   │       │   ├── agent_service.py                    # Bounded LLM tool-calling orchestrator + tier tool pruning + confirmation gate
│   │       │   ├── gateway_service.py                  # WhatsAppGatewayPort + WAHA, OpenWA, and loopback adapters + resolver
│   │       │   ├── llm_service.py                      # LlmClientPort + OpenAI-compatible/Gemini httpx & loopback adapters + resolver
│   │       │   ├── tool_registry.py                    # Unified ToolRegistry merging Domain, Script, Skill, MCP (+ future KB)
│   │       │   ├── domain_tools.py                     # Native TemuRiset tools (onboarding, search, TKT, docs, scheduling)
│   │       │   ├── script_service.py                   # Allowlisted async subprocess Python script runner + resolver
│   │       │   ├── skill_service.py                    # Progressive-disclosure SKILL.md index & safe reader
│   │       │   ├── mcp_service.py                      # Official `mcp` SDK client manager (Streamable HTTP / opt-in stdio) + resolver
│   │       │   ├── alert_service.py                    # Proactive opted-in alerts, weekly digest, targeted announcements
│   │       │   └── operator_service.py                 # Operator status (incl. token budget), allowlist CRUD, announcements
│   │       ├── helper/
│   │       │   ├── formatting.py                       # WhatsApp formatting & paragraph-safe message chunking
│   │       │   └── crypto.py                           # JID canonicalization, keyed HMAC-SHA256, Fernet envelope helper
│   │       ├── skills/                                 # Built-in progressive-disclosure Markdown playbooks
│   │       │   ├── investor-onboarding/SKILL.md
│   │       │   ├── tkt-readiness-guide/SKILL.md
│   │       │   └── pitch-scheduling-guide/SKILL.md
│   │       └── scripts/
│   │           └── registry.py                         # Explicit allowlist registry of approved read-only utility scripts
│   └── tests/
│       ├── unit/whatsapp/
│       │   ├── test_webhook_and_debounce.py
│       │   ├── test_scope_guard_and_token_budgets.py
│       │   ├── test_agent_loop_and_confirmations.py
│       │   ├── test_domain_tools_disclosure.py
│       │   ├── test_scripts_skills_mcp.py
│       │   ├── test_proactive_alerts_and_caps.py
│       │   └── test_failure_paths_and_privacy.py
│       └── integration/
│           ├── test_isolation.py                       # Register all new operator /api/v1/whatsapp/* routes
│           └── test_whatsapp_e2e_loopback.py           # Full Postgres + worker + loopback gateway/LLM/MCP flows
└── deployment/temuriset/
    └── compose.whatsapp.yml                            # Optional staging/pilot Docker Compose overlay for WA gateway
```

**Structure Decision**: Keep all Python backend orchestration inside `applications/temuriset-api/app/whatsapp/` following Rule 005 (`router.py`, `model/`, `repository/`, `service/`, `helper/`), while isolating the open-source WhatsApp Web gateway as an optional Docker Compose service (`dev-compose.yml` profile `whatsapp` and `deployment/temuriset/compose.whatsapp.yml`).

## Phased Delivery Sequence

Implementation should be split into clean, reviewable slices (or sequential tasks via `speckit-tasks`):

1. **Phase A — Foundation, Configuration, Errors & Data Model**:
   - Add `mcp` to `pyproject.toml` (`uv lock`).
   - Extend `settings.py`, `configuration.py`, `capabilities/service/service.py`, `codes.py`, `public.py`, and `sanitize.py`.
   - Ship expand-only migration `0033_whatsapp_chatbot.py`, ORM records, `BaseWhatsAppRepository`, and `SqlAlchemyWhatsAppRepository`.
   - Add optional WAHA Docker service profile to `dev-compose.yml` and `deployment/temuriset/compose.whatsapp.yml`.
2. **Phase B — Webhook Boundary, Gateway Port & Debounced Worker**:
   - Implement `WhatsAppGatewayPort` (`WahaGatewayAdapter`, `OpenWaGatewayAdapter`, `LoopbackGatewayAdapter`, `DisabledGatewayAdapter`) with a single `resolve_gateway_error()` resolver.
   - Implement `POST /api/v1/whatsapp/webhook` (HMAC verification, access-mode / allowlist check, idempotent inbound storage, debounce `whatsapp.process_turn` job scheduling).
   - Register `whatsapp.process_turn` in `app/worker/` with per-conversation row locking (`SELECT ... FOR UPDATE SKIP LOCKED`), typing indicator, message coalescing, and chunked outbound reply delivery.
3. **Phase C — Zero-LLM Fast Paths, Scope/Budget Guard, Bounded LLM Orchestrator, Scripts, Skills & MCP Client**:
   - Implement `ScopeGuardService` (zero-token fast paths for `STOP`/opt-out, active `YA`/`BATAL` confirmations, pure 6-digit email verification code replies, oversized input rejection, pre-LLM jailbreak filter, and consecutive off-topic cooldown) and `UsageService` (rolling hourly/daily turn caps, per-conversation daily token cap, global daily token circuit breaker recorded in `whatsapp_turn_usage`).
   - Implement `LlmClientPort` (`OpenAiCompatibleLlmAdapter`, `LoopbackLlmAdapter`) with `max_tokens=450` output cap, token usage reporting, and `resolve_llm_error()`.
   - Implement `SkillLoaderPort` (+ 3 built-in `SKILL.md` playbooks), `ScriptRunnerPort` (strict allowlist, `shell=False`, scrubbed env, timeout/byte cap), and `McpClientPort` (official `mcp` SDK, per-server allowlist, namespacing, timeout/byte cap).
   - Implement `AgentService` bounded tool-calling loop (`max_steps=4`, 6-turn / ~2,000-token history window, auth-tier tool schema pruning so guests never load registered-investor schemas, strict TemuRiset-only scope policy, prompt-injection data framing, `whatsapp_tool_executions` telemetry, and `whatsapp_pending_confirmations` pause/resume gate).
4. **Phase D — TemuRiset Investor Domain Tools (Flow 1 & Flow 2)**:
   - Flow 1 (Onboarding & Subscriptions): `subscribe_whatsapp_public`, `manage_whatsapp_subscription`, `start_whatsapp_account_link`, `complete_whatsapp_account_link` (passwordless 6-digit email verification via `IdentityService`).
   - Flow 2 (Concierge Q&A & Scheduling): `search_public_innovations`, `get_innovation_details`, `get_innovation_tkt_readiness`, `get_innovation_documents` (enforcing `policy.require` + `document_grants`), `get_pitch_schedule_context`, `propose_meeting_slots`, `accept_meeting_slot` (enforcing explicit confirmation + `Idempotency-Key` + `expected_version` through `SchedulingService`).
5. **Phase E — Proactive Targeted Investor Updates & Operator API**:
   - Register outbox consumer `whatsapp.investor_alerts` (`invention.published`, `invention.digest_enabled`, `invention.update_published`), weekly digest job `whatsapp.weekly_digest`, and `whatsapp.targeted_broadcast` job with live visibility rechecks, deduplication, 3/24h daily cap, and paced sends.
   - Implement operator endpoints (`GET /status`, allowlist CRUD, `POST /announcements`) guarded by operator policy and registered in `tests/integration/test_isolation.py`.
   - Export updated `contracts/openapi.json` via `make openapi`.

## Error Handling, Security & Privacy Controls

### New Internal Error Codes (`app/core/errors/codes.py` → `public.py`)

| Internal Code | Public Code | HTTP | Retryable | Trigger |
|---|---|---|---|---|
| `APP-WHATSAPP-UNAVAILABLE` | `WHATSAPP_UNAVAILABLE` | 503 | Yes (`retry_after_seconds=10, max_attempts=3`) | WA Gateway unreachable or 5xx |
| `APP-WHATSAPP-SIGNATURE-INVALID` | `WEBHOOK_UNAUTHORIZED` | 401 | No | Missing or invalid webhook HMAC signature |
| `APP-WHATSAPP-DISABLED` | `CAPABILITY_UNAVAILABLE` | 403 | No | `WHATSAPP_ADAPTER=off` |
| `APP-LLM-UNAVAILABLE` | `ASSISTANT_UNAVAILABLE` | 503 | Yes (`retry_after_seconds=5, max_attempts=2`) | LLM provider timeout, 429, or 5xx |
| `APP-LLM-REFUSED` | `ASSISTANT_REFUSED` | 422 | No | Malformed tool call, loop step-limit exceeded, invalid schema |
| `APP-MCP-UNAVAILABLE` | `TOOL_PROVIDER_UNAVAILABLE` | 503 | Yes (`retry_after_seconds=5, max_attempts=1`) | External MCP server timeout or transport error |
| `APP-SCRIPT-DENIED` | `FORBIDDEN` | 403 | No | Unregistered script ID or invalid parameter schema |
| `APP-SCRIPT-FAILED` | `TOOL_EXECUTION_FAILED` | 502 | No | Approved script non-zero exit or timeout |
| `APP-CONFIRMATION-EXPIRED` | `CONFIRMATION_EXPIRED` | 409 | No | Expired, used, or superseded confirmation |
| `APP-WHATSAPP-QUOTA-EXCEEDED` | `RATE_LIMITED` | 429 | Yes (`retry_after_seconds=3600, max_attempts=1`) | Per-conversation turn/token cap or global daily token budget reached |
| `APP-WHATSAPP-INPUT-TOO-LARGE` | `VALIDATION_FAILED` | 422 | No | Coalesced inbound message exceeds `WHATSAPP_MAX_INPUT_CHARS` |
| `APP-WHATSAPP-OFF-TOPIC-COOLDOWN` | `RATE_LIMITED` | 429 | Yes (`retry_after_seconds=900, max_attempts=1`) | Repeated consecutive off-topic prompts triggered temporary cooldown |

### Four Single-Point Resolvers (Rule 008 / EH-03)

1. `resolve_gateway_error(raw_error)` — normalizes WAHA/OpenWA/HTTPX failures without leaking gateway tokens or phone numbers.
2. `resolve_llm_error(raw_error)` — normalizes HTTP 429/5xx/timeouts/malformed JSON without exposing vendor jargon, prompts, or API keys.
3. `resolve_mcp_error(raw_error)` — normalizes MCP transport/JSON-RPC/timeout failures per server ID.
4. `resolve_script_error(raw_error)` — normalizes subprocess timeout, exit code, and oversized stdout without exposing stderr stack traces.

### Startup Configuration Validation (`app/capabilities/service/configuration.py`)

- Default profile (`WHATSAPP_ADAPTER=off`, `LLM_ADAPTER=off`) requires zero secrets and preserves existing startup behavior across all 3 compositions (`generic-base`, `generic-with-review`, `project-support-only`).
- `WHATSAPP_ADAPTER=loopback-gateway` and `LLM_ADAPTER=loopback-llm` are allowed **only** when `ENVIRONMENT=development` and require literal loopback URLs (`127.0.0.1` / `[::1]`).
- Any non-`off` WhatsApp adapter requires: valid `WHATSAPP_WEBHOOK_SECRET` (≥ 32 chars), valid `WHATSAPP_ENVELOPE_KEY` (dedicated Fernet key distinct from `EMAIL_ENVELOPE_KEY` and `CALENDAR_ENVELOPE_KEY`), and explicit `WHATSAPP_ACCESS_MODE` (`allowlist` | `open_investor_intake`).
- Any non-`off` LLM adapter requires explicit model identifier (`LLM_MODEL_ID`), non-secret model metadata, finite timeout (`1 <= LLM_TIMEOUT_SECONDS <= 60`), `1 <= WHATSAPP_MAX_AGENT_STEPS <= 6`, positive output cap (`64 <= LLM_MAX_OUTPUT_TOKENS <= 1024`, default `450`), positive input cap (`100 <= WHATSAPP_MAX_INPUT_CHARS <= 2000`, default `1000`), positive history caps (`1 <= WHATSAPP_HISTORY_MAX_TURNS <= 10`, default `6`), and positive integer hourly/daily turn & token quotas (`WHATSAPP_MAX_TURNS_PER_HOUR`, `WHATSAPP_MAX_TURNS_PER_DAY`, `WHATSAPP_MAX_TOKENS_PER_CONVERSATION_DAY`, `WHATSAPP_MAX_TOKENS_GLOBAL_DAY`).
- MCP servers configured via `MCP_SERVERS_JSON` (read from env, never published in capability manifest) are validated at startup: every server must declare an explicit `allowed_tools` list, finite timeout, and transport (`streamable_http` or `stdio`, with `stdio` refused outside explicitly permitted environments unless pinned to an allowlisted executable).

## Evidence & Verification Plan

Implementation is complete only when all of the following pass with recorded output:

1. **Unit tests (`tests/unit/whatsapp/`)**:
   - Webhook HMAC validation (valid, missing, tampered, replay deduplication, burst debouncing).
   - Scope guard & token budgets (`test_scope_guard_and_token_budgets.py`): zero-LLM fast paths (`STOP`, active `YA`/`BATAL` confirmation, pure 6-digit OTP reply, oversized input > `1,000` chars) assert `llm_client.call_count == 0`; auth-tier tool pruning asserts guests never send registered-investor tool schemas to the LLM; off-topic refusal increments consecutive counter and trips zero-LLM cooldown after 3 consecutive refusals; per-conversation hourly/daily turn caps, per-conversation daily token cap, and global daily token circuit breaker block further LLM calls while keeping `STOP` functional.
   - Agent loop (multi-step tool chaining, skill progressive disclosure, script allowlist & env scrubbing, MCP namespacing & timeout, `max_steps` stop, prompt-injection data framing).
   - Domain disclosure rules (guest public-only vs. registered investor; TKT `null` → `"Belum ditentukan"`; document grant present vs. absent vs. revoked; pitch scheduling on approved vs. unapproved pitch; explicit confirmation pause, expiry, and idempotent replay).
   - Proactive alerts (live visibility recheck, opt-out suppression, 3/24h cap, unique delivery deduplication, demo labelling).
   - Failure-path & privacy tests (Rule 008 item 10): inject fake `sk-test-secret`, fake webhook secret, fake email, and fake phone JID across every error boundary; assert message, code, envelope, `request_id`, recorded failure, recovery fields, and **zero** secret/PII leakage.
2. **Integration tests (`tests/integration/`)**:
   - Register every new `/api/v1/whatsapp/*` operator route in `tests/integration/test_isolation.py` and verify two-party/non-operator isolation (`NOT_FOUND`/`FORBIDDEN`).
   - Run `test_whatsapp_e2e_loopback.py` against real PostgreSQL 17 + `app.worker` + loopback WA gateway double + loopback LLM double + local synthetic MCP server exercising all 5 User Stories end-to-end.
   - Verify expand-only migration compatibility (`alembic upgrade head`, `alembic check`, and `temuriset-migration-compat.yml`).
3. **Standard repository gates**:
   - `make check` inside `applications/temuriset-api/` (ruff lint/format, ≥ 80% coverage, unit + integration tests).
   - `make openapi && git diff --exit-code ../../contracts/openapi.json`.
   - `python3 applications/generic/temuriset/docs/roadmap/check_traceability.py`.
   - Docker image build + Trivy HIGH/CRITICAL scan.

## Complexity Tracking

| Addition | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Isolated Docker WhatsApp Gateway service (WAHA / OpenWA) | WhatsApp Web protocol requires a persistent Node/browser or WebSocket session separated from Python HTTP/worker lifecycles. | Embedding a browser/WhatsApp client inside `temuriset-api` would break Python-only image hygiene, bloat RAM, drop WA sessions on every API deploy, and risk Trivy vulnerabilities. |
| Official `mcp` Python SDK (`pyproject.toml`) | Required to connect cleanly to external MCP servers (`Streamable HTTP` / `stdio`) for tool discovery and execution. | Hand-rolling MCP session negotiation and JSON-RPC transport over raw `httpx` is brittle and duplicates standard protocol handling. |
| 9 dedicated `whatsapp_*` tables | Separates encrypted channel state, account links, subscriptions, deduplication, audit telemetry, token-budget ledger, and single-use action confirmations without mutating any existing TemuRiset table. | Storing WhatsApp state on existing tables would break expand-only migration compatibility (`temuriset-migration-compat.yml`) and couple core web entities to a gated optional channel. |
