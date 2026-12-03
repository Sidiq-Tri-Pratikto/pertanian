# Implementation plan · 070 WhatsApp agent orchestrator, token budgets & scope guardrails

**Scope**: [spec.md](spec.md) · [Port contracts](contracts/agent-ports.md) · [Milestone ADRs](../069-whatsapp-gateway-foundation/research.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Summary

Replace Slice 069's minimal turn handler with the full guarded orchestration pipeline inside `applications/temuriset-api/app/whatsapp/service/`: `ScopeGuardService` → `UsageService` → `AgentService` → `LlmClientPort` + `ToolRegistry`. Zero new external Python packages are required (reuses existing `httpx` and `cryptography`).

## Migration (`0036_whatsapp_agent_guardrails.py`)

Strictly **expand-only** (`down_revision = "0035"`, zero mutations to existing tables):

1. **`whatsapp_tool_executions`**: `id` (UUID PK), `conversation_id` (FK `whatsapp_conversations.id` `ON DELETE CASCADE`), `turn_id` (`UUID`), `step_index` (`INTEGER >= 1`), `tool_source` (`DOMAIN | SCRIPT | SKILL | MCP`), `tool_name` (`VARCHAR(128)`), `side_effect` (`READ_ONLY | MUTATING`), `sanitized_args` (`JSONB` DEFAULT `'{}'`), `outcome` (`SUCCEEDED | FAILED | DENIED | TIMED_OUT | AWAITING_CONFIRMATION`), `duration_ms` (`INTEGER >= 0`), `error_code` (`VARCHAR(64)` NULL), `reference_id` (`VARCHAR(64)` NULL), `created_at`.
2. **`whatsapp_pending_confirmations`**: `id`, `conversation_id` (FK `ON DELETE CASCADE`), `turn_id`, `tool_source` (`DOMAIN | SCRIPT | MCP`), `tool_name`, `arguments_encrypted` (`TEXT`, Fernet), `summary_text` (`TEXT`), `idempotency_key` (`VARCHAR(128)`), `expected_version` (`INTEGER` NULL), `status` (`PENDING | CONFIRMED | DECLINED | EXPIRED | SUPERSEDED`), `expires_at` (`TIMESTAMPTZ`, default `+5 min`), `decided_at` (`TIMESTAMPTZ` NULL), `version`, `created_at`, `updated_at`.
   - Partial unique index `uq_wa_confirmations_active_conv` on `(conversation_id) WHERE status = 'PENDING'`.
3. **`whatsapp_turn_usage`**: `id`, `conversation_id` (FK `ON DELETE CASCADE`), `turn_id`, `execution_path` (`LLM_IN_SCOPE | LLM_OFF_TOPIC_REFUSED | FAST_PATH_ZERO_TOKEN | BLOCKED_QUOTA | BLOCKED_INPUT_TOO_LARGE | BLOCKED_OFF_TOPIC_COOLDOWN`), `model_id` (`VARCHAR(64)` NULL when `llm_calls = 0`), `llm_calls`, `prompt_tokens`, `completion_tokens`, `total_tokens`, `created_at`.
   - Indexes `ix_wa_turn_usage_conv_created` on `(conversation_id, created_at DESC)` and `ix_wa_turn_usage_global_day` on `(created_at DESC) INCLUDE (total_tokens, execution_path)`.

## Error Codes & Startup Configuration

### New internal error codes (`app/core/errors/codes.py` → `public.py`)

| Internal Code | Public Code | HTTP | Retryable | Trigger |
|---|---|---|---|---|
| `APP-LLM-UNAVAILABLE` | `ASSISTANT_UNAVAILABLE` | 503 | Yes (`retry_after_seconds=5, max_attempts=2`) | LLM timeout, 429, or 5xx |
| `APP-LLM-REFUSED` | `ASSISTANT_REFUSED` | 422 | No | Malformed tool call, step limit exceeded, invalid schema |
| `APP-CONFIRMATION-EXPIRED` | `CONFIRMATION_EXPIRED` | 409 | No | Expired, used, or superseded confirmation |
| `APP-WHATSAPP-QUOTA-EXCEEDED` | `RATE_LIMITED` | 429 | Yes (`retry_after_seconds=3600, max_attempts=1`) | Per-chat or global token/turn cap reached |
| `APP-WHATSAPP-INPUT-TOO-LARGE` | `VALIDATION_FAILED` | 422 | No | Coalesced input > `WHATSAPP_MAX_INPUT_CHARS` |
| `APP-WHATSAPP-OFF-TOPIC-COOLDOWN` | `RATE_LIMITED` | 429 | Yes (`retry_after_seconds=900, max_attempts=1`) | 3 consecutive off-topic refusals triggered cooldown |

Single resolver: `resolve_llm_error(raw_error)` normalizing HTTP 429/5xx/timeout/malformed JSON without exposing vendor names, prompts, or API keys.

### Startup validation (`app/capabilities/service/configuration.py`)

- Default `LLM_ADAPTER=off` requires zero LLM secrets.
- `LLM_ADAPTER=loopback-llm` allowed only when `ENVIRONMENT=development` with literal loopback URL.
- Non-`off` LLM adapter validates `LLM_MODEL_ID`, `1 <= LLM_TIMEOUT_SECONDS <= 60`, `1 <= WHATSAPP_MAX_AGENT_STEPS <= 6`, `64 <= LLM_MAX_OUTPUT_TOKENS <= 1024` (default `450`), `100 <= WHATSAPP_MAX_INPUT_CHARS <= 2000` (default `1000`), `1 <= WHATSAPP_HISTORY_MAX_TURNS <= 10` (default `6`), and positive integer quotas (`WHATSAPP_MAX_TURNS_PER_HOUR=20`, `WHATSAPP_MAX_TURNS_PER_DAY=60`, `WHATSAPP_MAX_TOKENS_PER_CONVERSATION_DAY=25000`, `WHATSAPP_MAX_TOKENS_GLOBAL_DAY=500000`).

## Target file additions

```text
applications/generic/temuriset/applications/temuriset-api/
├── migrations/versions/0036_whatsapp_agent_guardrails.py
├── app/whatsapp/
│   ├── service/
│   │   ├── scope_guard.py            # Zero-LLM fast paths, input cap, pre-LLM filter & cooldown
│   │   ├── usage_service.py          # Rolling hourly/daily turn & token budget enforcement
│   │   ├── llm_service.py            # LlmClientPort + OpenAiCompatibleLlmAdapter + LoopbackLlmAdapter + resolver
│   │   ├── tool_registry.py          # Unified ToolDefinition registry + auth-tier schema pruning
│   │   └── agent_service.py          # Bounded async tool loop (max_steps=4) + confirmation gate + framing
│   ├── service/operator_service.py   # Extend GET /status with llm_adapter & daily_usage metrics
│   └── repository/...                # Add persistence for executions, confirmations & turn usage
└── tests/
    ├── unit/whatsapp/{test_scope_guard_and_token_budgets.py,test_agent_loop_and_confirmations.py}
    └── integration/whatsapp/test_agent_guardrails.py
```

## Delivery sequence

1. Add `LLM_*`, quota, and scope settings + startup validation + 6 error codes.
2. Ship expand-only migration `0036_whatsapp_agent_guardrails.py`, ORM models, and repository methods.
3. Implement `UsageService` and `ScopeGuardService` (with pluggable fast-path hooks for `STOP` and 6-digit OTP wired by Spec `071`).
4. Implement `LlmClientPort` (`httpx` OpenAI-compatible + `loopback-llm`) and `resolve_llm_error()`.
5. Implement `ToolRegistry` (tier pruning) and `AgentService` (bounded loop, prompt-injection framing, confirmation pause/resume, `whatsapp_tool_executions` telemetry).
6. Extend `GET /api/v1/whatsapp/status` with `llm_adapter` and `daily_usage`, regenerate `contracts/openapi.json`, and run tests.

## Verification & evidence

- Unit tests asserting `llm_client.call_count == 0` on `STOP`, active `YA`/`BATAL`, pure 6-digit OTP, oversized input, 3-strike cooldown, and hourly/daily/global quota blocks.
- Unit tests verifying guest turns strip `REGISTERED_INVESTOR` tool schemas, `MUTATING` tools pause behind single-use 5-min confirmations, duplicate confirmations never re-run, and injected fake `sk-test-secret` never leaks in errors.
- Integration test against Postgres + `loopback-llm` + `loopback-gateway` exercising full turn lifecycle and `daily_usage` reporting.
- Standard gates: `make check`, `make openapi && git diff --exit-code ../../contracts/openapi.json`, `alembic check`, `migration_compat.sh`.
