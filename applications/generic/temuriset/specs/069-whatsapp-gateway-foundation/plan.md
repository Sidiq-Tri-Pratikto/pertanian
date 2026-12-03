# Implementation plan · 069 WhatsApp gateway foundation & webhook boundary

**Scope**: [spec.md](spec.md) · [Milestone ADRs](research.md) · [OpenAPI contract](contracts/gateway-api.yaml) · [Quickstart](quickstart.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Summary

Introduce `applications/temuriset-api/app/whatsapp/` following Rule 005 (`router.py`, `model/`, `repository/`, `service/`, `helper/`) and isolate the open-source WhatsApp Web gateway (**WAHA** primary, **OpenWA Easy API** compatible) as an optional Docker Compose service behind `WhatsAppGatewayPort`. FastAPI verifies HMAC-SHA256 webhook signatures, enforces access mode/allowlist, stores Fernet-encrypted inbound messages idempotently, and schedules debounced `whatsapp.process_turn` jobs in PostgreSQL for `python -m app.worker`.

In Slice 069, `whatsapp.process_turn` executes a minimal deterministic turn handler (handling unsupported media and acknowledging text messages via a pluggable `TurnHandler` protocol) so the full webhook → worker → gateway pipeline is end-to-end testable before Slice `070` plugs in the guardrailed LLM orchestrator.

## Migration (`0035_whatsapp_gateway_foundation.py`)

Strictly **expand-only** (`down_revision = "0034"`, zero mutations to existing tables):

1. **`whatsapp_conversations`**: `id` (UUID PK), `gateway_session` (`VARCHAR(64)`), `chat_jid_hmac` (`CHAR(64)`), `chat_jid_encrypted` (`TEXT`, Fernet), `chat_kind` (`DIRECT | GROUP`), `locale` (`id | en`), `onboarding_state` (`VARCHAR(32)` DEFAULT `'NEW'`), `active_invention_id` (UUID NULL FK `inventions.id` `ON DELETE SET NULL`), `pending_debounce_until` (`TIMESTAMPTZ` NULL), `consecutive_off_topic_count` (`INTEGER` DEFAULT `0`), `off_topic_cooldown_until` (`TIMESTAMPTZ` NULL), `last_message_at` (`TIMESTAMPTZ` NULL), `status` (`ACTIVE | PAUSED | BLOCKED`), `version` (`INTEGER` DEFAULT `1`), `created_at`, `updated_at`.
   - Unique index `uq_wa_conversations_session_jid` on `(gateway_session, chat_jid_hmac)`.
   - Partial index `ix_wa_conversations_active_invention` on `(active_invention_id) WHERE active_invention_id IS NOT NULL`.
2. **`whatsapp_allowlist_entries`**: `id`, `gateway_session`, `chat_jid_hmac`, `chat_jid_masked` (`+62***8901`), `chat_kind` (`DIRECT | GROUP`), `label` (`VARCHAR(120)`), `enabled` (`BOOLEAN`), `created_by_account_id` (FK `accounts.id`), `version`, `created_at`, `updated_at`.
   - Unique index on `(gateway_session, chat_jid_hmac)`.
3. **`whatsapp_messages`**: `id`, `conversation_id` (FK `whatsapp_conversations.id` `ON DELETE CASCADE`), `gateway_session`, `external_message_id` (`VARCHAR(160)` NULL on unsent outbound), `direction` (`INBOUND | OUTBOUND`), `message_type` (`TEXT | UNSUPPORTED_MEDIA`), `body_encrypted` (`TEXT`, Fernet, max 4,096 chars), `processing_status` (`RECEIVED | COALESCED | PROCESSING | PROCESSED | SENT | FAILED`), `turn_id` (`UUID` NULL), `referenced_invention_id` (`UUID` NULL), `error_code` (`VARCHAR(64)` NULL), `reference_id` (`VARCHAR(64)` NULL), `created_at`.
   - Partial unique index `uq_wa_messages_external_id` on `(gateway_session, external_message_id) WHERE external_message_id IS NOT NULL`.
   - Indexes on `(conversation_id, created_at DESC)` and pending inbound `(conversation_id, processing_status) WHERE direction = 'INBOUND' AND processing_status = 'RECEIVED'`.

## Ports, Errors & Configuration

### `WhatsAppGatewayPort` (`app/whatsapp/service/gateway_service.py`)

- `check_health() -> bool` (`3 s` timeout)
- `send_seen(session, chat_jid, message_id) -> None` (`2 s` best-effort, non-fatal)
- `set_typing(session, chat_jid, active) -> None` (`2 s` best-effort, non-fatal)
- `send_text(session, chat_jid, text, reply_to=None) -> GatewaySendResult` (`10 s` timeout)
- Adapters: `off` (`DisabledGatewayAdapter`), `loopback-gateway` (dev/CI literal `127.0.0.1`/`[::1]` only), `http-gateway` (WAHA and OpenWA Easy API profiles).
- Single resolver: `resolve_gateway_error(raw_error)` normalizing HTTP/network failures without exposing gateway API keys or phone JIDs.

### Error codes (`app/core/errors/codes.py` → `public.py`) & sanitization (`sanitize.py`)

| Internal Code | Public Code | HTTP | Retryable |
|---|---|---|---|
| `APP-WHATSAPP-UNAVAILABLE` | `WHATSAPP_UNAVAILABLE` | 503 | Yes (`retry_after_seconds=10, max_attempts=3`) |
| `APP-WHATSAPP-SIGNATURE-INVALID` | `WEBHOOK_UNAUTHORIZED` | 401 | No |
| `APP-WHATSAPP-DISABLED` | `CAPABILITY_UNAVAILABLE` | 403 | No |

Extend `app/core/errors/sanitize.py` to redact `phone`, `chat_id`, `chat_jid`, `sender`, `webhook_secret`, and WhatsApp JID patterns (`@c.us`, `@s.whatsapp.net`, `@g.us`).

### Startup configuration validation (`app/capabilities/service/configuration.py`)

- Default (`WHATSAPP_ADAPTER=off`) requires zero secrets across all 3 compositions (`generic-base`, `generic-with-review`, `project-support-only`).
- `WHATSAPP_ADAPTER=loopback-gateway` allowed only when `ENVIRONMENT=development` with literal loopback URL.
- Non-`off` adapter requires `WHATSAPP_WEBHOOK_SECRET` (≥ 32 chars), dedicated Fernet `WHATSAPP_ENVELOPE_KEY` (distinct from `EMAIL_ENVELOPE_KEY` and `CALENDAR_ENVELOPE_KEY`), and explicit `WHATSAPP_ACCESS_MODE` (`allowlist | open_investor_intake`).

## Target file layout

```text
applications/generic/temuriset/
├── applications/temuriset-api/
│   ├── dev-compose.yml                                 # Optional `whatsapp` profile (WAHA container)
│   ├── .env.example                                    # Safe default WHATSAPP_* env vars
│   ├── migrations/versions/0035_whatsapp_gateway_foundation.py
│   ├── app/
│   │   ├── main.py                                     # Mount whatsapp_router under /api/v1
│   │   ├── core/settings.py                            # Validated WHATSAPP_* settings
│   │   ├── core/errors/{codes.py,public.py,sanitize.py}
│   │   ├── capabilities/service/{configuration.py,service.py}
│   │   ├── worker/__main__.py                          # Register whatsapp.process_turn handler
│   │   └── whatsapp/
│   │       ├── __init__.py
│   │       ├── router.py                               # POST /webhook, GET /status, /allowlist CRUD
│   │       ├── model/{models.py,schema.py}
│   │       ├── repository/{base_repository.py,sqlalchemy/{models.py,repository.py}}
│   │       ├── service/{gateway_service.py,webhook_service.py,turn_worker.py,operator_service.py}
│   │       └── helper/{crypto.py,formatting.py}
│   └── tests/
│       ├── unit/whatsapp/{test_webhook_and_debounce.py,test_gateway_and_privacy.py}
│       └── integration/{test_isolation.py,whatsapp/test_gateway_foundation.py}
└── deployment/temuriset/compose.whatsapp.yml           # Optional staging/pilot WAHA overlay
```

## Delivery sequence

1. Add `WHATSAPP_*` settings, startup validation, manifest entry, error codes, and `sanitize.py` redaction rules.
2. Ship expand-only migration `0035_whatsapp_gateway_foundation.py`, ORM records, crypto/formatting helpers, and `SqlAlchemyWhatsAppRepository`.
3. Implement `WhatsAppGatewayPort` (`off`, `loopback-gateway`, WAHA, OpenWA) and `resolve_gateway_error()`.
4. Implement `WebhookService`, `OperatorService`, `router.py`, and `whatsapp.process_turn` worker handler (`SELECT ... FOR UPDATE SKIP LOCKED`, debounce coalescing, unsupported-media notice, chunked sends).
5. Add WAHA Docker Compose profile (`dev-compose.yml`, `deployment/temuriset/compose.whatsapp.yml`), register operator routes in `tests/integration/test_isolation.py`, regenerate `contracts/openapi.json`, and run verification gates.

## Verification & evidence

- Unit tests: HMAC validation (valid, missing, tampered), replay dedup, burst debouncing, chunk splitting, JID HMAC/Fernet roundtrip, synthetic secret/JID redaction across all gateway errors.
- Integration tests: Postgres + `app.worker` + `loopback-gateway` double proving serialized turn execution, allowlist enforcement, and `test_isolation.py` non-operator denial.
- Standard gates: `make check`, `make openapi && git diff --exit-code ../../contracts/openapi.json`, `alembic check`, `migration_compat.sh`, `check_traceability.py`.
