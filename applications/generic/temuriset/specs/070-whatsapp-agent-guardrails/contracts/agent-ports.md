# Internal Agent & Guardrail Port Contracts (`070-whatsapp-agent-guardrails`)

**Spec**: [spec.md](../spec.md) · [Plan](../plan.md)

## 1. `LlmClientPort` (`app/whatsapp/service/llm_service.py`)

```python
async def complete(
    self,
    *,
    messages: Sequence[LlmMessage],
    tools: Sequence[ToolSchema],
    temperature: float = 0.2,
    max_tokens: int = 450,
    timeout_seconds: float = 15.0,
) -> LlmCompletion: ...
```

- **`LlmCompletion`**: `text: str | None`, `tool_calls: tuple[LlmToolCall, ...]`, `usage: TokenUsage(prompt_tokens, completion_tokens, total_tokens)`, `model_id: str`, `model_version: str`, `finish_reason: Literal["stop", "tool_calls", "length", "content_filter"]`.
- **Error resolver (`resolve_llm_error`)**:
  - Timeout / HTTP 429 / HTTP 5xx → `APP-LLM-UNAVAILABLE` (max 1 bounded retry)
  - Malformed tool call JSON / invalid schema → `APP-LLM-REFUSED` (no retry)

## 2. `ScopeGuardService` & `UsageService` (`scope_guard.py`, `usage_service.py`)

Evaluated strictly **before** `LlmClientPort`:

1. **Zero-LLM Fast Paths (`FAST_PATH_ZERO_TOKEN`, 0 tokens)**:
   - Exact opt-out (`STOP`, `BERHENTI`, `BERHENTI LANGGANAN`, `UNSUBSCRIBE`) → triggers registered opt-out hook (always allowed even if quotas are exhausted).
   - Active pending confirmation (`status == 'PENDING'`): `"YA"`/`"KONFIRMASI"`/`"YES"` executes pinned action idempotently; `"TIDAK"`/`"BATAL"`/`"NO"` declines it.
   - Active email verification (`onboarding_state == 'AWAITING_EMAIL_CODE'`): pure `^\d{6}$` invokes verification hook directly.
   - Unsupported media (`UNSUPPORTED_MEDIA`) → text-only notice.
2. **Pre-LLM Input, Cooldown & Quota Checks (0 tokens)**:
   - Coalesced turn `> WHATSAPP_MAX_INPUT_CHARS` (`1,000`) → `BLOCKED_INPUT_TOO_LARGE`.
   - Active `off_topic_cooldown_until > clock.now()` → `BLOCKED_OFF_TOPIC_COOLDOWN`.
   - Obvious jailbreak / prompt-extraction probes → immediate concise refusal + increments `consecutive_off_topic_count`.
   - `UsageService` rolling limits: `20` turns/hr, `60` turns/day, `25,000` tokens/chat/day, `500,000` tokens/global/day → `BLOCKED_QUOTA`.
3. **In-Loop Prompt & Payload Controls**:
   - `ToolRegistry.schemas_for(tier)` exposes ONLY `PUBLIC` tool schemas to guests/unlinked chats.
   - Rolling history trimmed to `6` turns (`~2,000` tokens); compact header carries `active_invention_id` and `onboarding_state`.
   - Tool result cap: `≤ 4 KiB` domain, `≤ 8 KiB` scripts/MCP.
   - Off-topic LLM refusal (`LLM_OFF_TOPIC_REFUSED`) increments `consecutive_off_topic_count`; reaching `3` sets `off_topic_cooldown_until = now + 15 min`.

## 3. `ToolDefinition` & Confirmation Gate (`tool_registry.py`, `agent_service.py`)

```python
ToolDefinition(
    name: str,
    source: Literal["DOMAIN", "SCRIPT", "SKILL", "MCP"],
    description: str,
    parameters_schema: dict[str, Any],
    side_effect: Literal["READ_ONLY", "MUTATING"],
    auth_level: Literal["PUBLIC", "REGISTERED_INVESTOR"],
    timeout_seconds: float,
    handler: ToolHandler,
)
```

- **`READ_ONLY`**: Executes immediately inside the reasoning loop.
- **`MUTATING`**: Supersedes any older `PENDING` confirmation on the conversation, inserts a new `whatsapp_pending_confirmations` row (`expires_at = now + 5 min`, encrypted args, deterministic `idempotency_key`, optional `expected_version`), logs `AWAITING_CONFIRMATION` in `whatsapp_tool_executions`, and asks the user for explicit confirmation.
- **State transitions**: `PENDING` → `CONFIRMED` (row locked `FOR UPDATE`, idempotent execution), `DECLINED`, `EXPIRED` (evaluated lazily when `clock.now() >= expires_at`), or `SUPERSEDED`.
