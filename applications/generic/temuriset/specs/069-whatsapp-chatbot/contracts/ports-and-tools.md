# Internal Ports, Gateway Adapters & Agent Tool Contracts (`069-whatsapp-chatbot`)

**Branch**: `069-whatsapp-chatbot` | **Date**: 2026-12-02 | **Spec**: [spec.md](../spec.md)

This document specifies the narrow Python protocols (`typing.Protocol`), gateway normalization rules, and LLM tool schemas used inside `applications/temuriset-api/app/whatsapp/`.

---

## 1. External Integration Ports

### 1.1 `WhatsAppGatewayPort` (`app/whatsapp/service/gateway_service.py`)

Abstracts outbound messaging and presence so the Dockerized gateway can be swapped without changing orchestration logic.

- `async def check_health(self) -> bool` — Bounded `3 s` readiness probe to gateway health endpoint.
- `async def send_seen(self, *, session: str, chat_jid: str, message_id: str) -> None` — Best-effort read receipt (`2 s` timeout; failures logged as non-fatal debug).
- `async def set_typing(self, *, session: str, chat_jid: str, active: bool) -> None` — Best-effort typing presence (`2 s` timeout; failures non-fatal).
- `async def send_text(self, *, session: str, chat_jid: str, text: str, reply_to: str | None = None) -> GatewaySendResult` — Sends one formatted text message (`10 s` timeout, returns `external_message_id`; failures resolved through `resolve_gateway_error()`).

#### Supported Adapters

| Adapter (`WHATSAPP_ADAPTER`) | Inbound Webhook Mapping | Outbound REST Endpoints |
|---|---|---|
| `off` | Disabled (`403 CAPABILITY_UNAVAILABLE`) | Refuses all sends |
| `loopback-gateway` *(dev/CI only)* | Normalized JSON on literal loopback (`127.0.0.1` / `[::1]`) | `POST {url}/sendText`, `POST {url}/typing`, `GET {url}/health` |
| `http-gateway` (WAHA profile) | `event == "message"`, `payload.{id, from, fromMe, body, hasMedia}` | `POST /api/sendText`, `POST /api/startTyping`, `POST /api/stopTyping`, `GET /api/sessions/{session}` with `X-Api-Key` |
| `http-gateway` (OpenWA Easy API profile) | `event == "onMessage"`, `data.{id, from, fromMe, body, isGroupMsg, type}` normalized at webhook boundary | `POST /sendText`, `POST /simulateTyping`, `GET /health` with `api_key` header |

---

### 1.2 `LlmClientPort` (`app/whatsapp/service/llm_service.py`)

Provider-neutral async interface supporting multi-step function/tool calling with strict token caps and usage accounting.

- `async def complete(self, *, messages: Sequence[LlmMessage], tools: Sequence[ToolSchema], temperature: float = 0.2, max_tokens: int = 450, timeout_seconds: float = 15.0) -> LlmCompletion`
- `LlmCompletion` returns:
  - `text: str | None` (assistant final reply when no tool calls remain)
  - `tool_calls: tuple[LlmToolCall, ...]` (each with `call_id`, `name`, `arguments: dict[str, Any]`)
  - `usage: TokenUsage` (`prompt_tokens: int`, `completion_tokens: int`, `total_tokens: int`; persisted into `whatsapp_turn_usage`)
  - `model_id: str`, `model_version: str` (from trusted configuration / response metadata)
  - `finish_reason: Literal["stop", "tool_calls", "length", "content_filter"]`
- Failures map through one resolver `resolve_llm_error(raw_error)`:
  - Timeout / HTTP 429 / HTTP 5xx → `APP-LLM-UNAVAILABLE` (at most 1 bounded retry with short backoff)
  - Malformed tool call JSON / unknown schema → `APP-LLM-REFUSED` (no retry)

---

### 1.2b `ScopeGuardService` & `UsageService` (`app/whatsapp/service/scope_guard.py`, `usage_service.py`)

Runs **before** `LlmClientPort` on every turn to guarantee predictable token costs and strict TemuRiset query scoping:

1. **Zero-LLM Fast Paths (0 tokens, always evaluated first)**:
   - Exact opt-out (`STOP`, `BERHENTI`, `BERHENTI LANGGANAN`, `UNSUBSCRIBE`) → deactivates active WhatsApp subscriptions immediately (works even when token quotas are exhausted).
   - Active pending confirmation (`whatsapp_pending_confirmations.status == 'PENDING'`): exact `"YA"`/`"KONFIRMASI"`/`"YES"` executes the pinned idempotent action; `"TIDAK"`/`"BATAL"`/`"NO"` declines it.
   - Active email verification (`onboarding_state == 'AWAITING_EMAIL_CODE'`): pure 6-digit numeric reply (`^\d{6}$`) invokes `complete_whatsapp_account_link` directly.
   - Unsupported media (`message_type == 'UNSUPPORTED_MEDIA'`) → polite text-only notice.
2. **Pre-LLM Input, Cooldown & Quota Checks (0 tokens)**:
   - Coalesced turn length `> WHATSAPP_MAX_INPUT_CHARS` (default `1,000`) → polite shorten-message reply (`BLOCKED_INPUT_TOO_LARGE`).
   - Active `off_topic_cooldown_until > clock.now()` → concise TemuRiset-scope reminder (`BLOCKED_OFF_TOPIC_COOLDOWN`).
   - Obvious jailbreak / prompt-extraction probes → immediate concise refusal + increments `consecutive_off_topic_count`.
   - Rolling quota check via `UsageService`: enforces `WHATSAPP_MAX_TURNS_PER_HOUR` (`20`), `WHATSAPP_MAX_TURNS_PER_DAY` (`60`), `WHATSAPP_MAX_TOKENS_PER_CONVERSATION_DAY` (`25,000`), and `WHATSAPP_MAX_TOKENS_GLOBAL_DAY` (`500,000`) → polite two-clause limit notice (`BLOCKED_QUOTA`).
3. **In-Loop Prompt & Payload Budgets**:
   - **Auth-tier tool pruning**: `ToolRegistry.schemas_for(tier)` exposes ONLY `PUBLIC` tool schemas to guests/unlinked chats; registered-only tools, scripts, and MCP schemas are omitted entirely for guests.
   - **Rolling history trim**: At most `WHATSAPP_HISTORY_MAX_TURNS` (`6`) recent turns capped at `~2,000` tokens; structured `active_invention_id` and `onboarding_state` travel in a compact system header.
   - **Compact tool result cap**: Domain tools return projected summaries (`≤ 4 KiB`); scripts and MCP results truncate cleanly at `≤ 8 KiB`.
   - **Strict system-prompt scope refusal**: Assistant must serve only TemuRiset discovery, onboarding/subscription, TKT/documents, pitching scheduling, and registered TemuRiset capabilities; off-topic prompts return a brief fixed refusal (`LLM_OFF_TOPIC_REFUSED`), incrementing `consecutive_off_topic_count` (tripping a 15-minute cooldown after 3 consecutive refusals).

---

### 1.3 Capability Provider Ports

All four capability sources register uniform `ToolDefinition(name, source, description, parameters_schema, side_effect, auth_level, timeout_seconds, handler)` entries inside `ToolRegistry`:

- **`auth_level`**:
  - `PUBLIC`: callable by both guests and registered investors (reads public projections only)
  - `REGISTERED_INVESTOR`: requires an active verified `whatsapp_account_links` record whose live `Principal` passes `app/access/service/policy.py`
- **`side_effect`**:
  - `READ_ONLY`: executes immediately inside the reasoning loop
  - `MUTATING`: pauses execution and creates a `whatsapp_pending_confirmations` record requiring explicit user confirmation before execution (except explicit opt-in/opt-out and verification-code submission which are themselves direct user confirmations)

#### `SkillLoaderPort` (`app/whatsapp/service/skill_service.py`)
- `list_skill_summaries() -> tuple[SkillSummary, ...]` — parses YAML frontmatter (`name`, `description`) from `app/whatsapp/skills/*/SKILL.md` at startup; injected concisely into system prompt.
- `read_skill(name: str) -> str` — validates `^[a-z0-9][a-z0-9-]{0,63}$`, resolves path strictly inside skills root (rejects traversal/symlinks), returns bounded Markdown instructions (≤ 16 KiB).

#### `ScriptRunnerPort` (`app/whatsapp/service/script_service.py`)
- `list_approved_scripts() -> tuple[ScriptSpec, ...]` — declarative allowlist only.
- `async def run_script(script_id: str, arguments: dict[str, Any]) -> ScriptResult` — validates `script_id` in allowlist, validates `arguments` against the script's Pydantic schema, invokes `asyncio.create_subprocess_exec(sys.executable, str(script_path), "--json-input", payload, shell=False, env=SCRUBBED_ENV)` with hard timeout (default `10 s`) and stdout/stderr cap (`8 KiB`).

#### `McpClientPort` (`app/whatsapp/service/mcp_service.py`)
- Uses official Python `mcp` SDK (`ClientSession`, `streamablehttp_client`, optional `stdio_client` when explicitly allowed).
- `async def list_allowed_tools() -> tuple[ToolDefinition, ...]` — discovers tools per configured server, filters strictly against `server.allowed_tools`, namespaces as `mcp__{server_id}__{tool_name}`, defaults `side_effect="MUTATING"` unless explicitly listed in `server.read_only_tools`.
- `async def call_tool(server_id: str, tool_name: str, arguments: dict[str, Any], timeout_seconds: float) -> dict[str, Any]` — enforces timeout and `8 KiB` result truncation; wraps errors via `resolve_mcp_error()`.

#### Future Knowledge Base Extension Seam (`FR-018`)
- Deferred from Spec 069. When implemented in a follow-up spec, a `search_knowledge_base` tool attaches either as a `DOMAIN` tool or as a configured `MCP` server (`mcp__kb__search`) through `ToolRegistry` with zero changes to `AgentService`, `webhook_service.py`, or `WhatsAppGatewayPort`.

---

## 2. Native TemuRiset Domain Tool Schemas (`app/whatsapp/service/domain_tools.py`)

### Flow 1 — Investor Onboarding & WhatsApp Subscriptions

| Tool Name | Auth Level | Side Effect | Input Parameters | Behavior & Domain Authority |
|---|---|---|---|---|
| `subscribe_whatsapp_public` | `PUBLIC` | `READ_ONLY` *(user-initiated opt-in)* | `{scope: "TOPICS" \| "FOLLOW_INVENTION", sectors?: string[], stages?: string[], keywords?: string[] (<=5), invention_id?: uuid}` | Creates/updates active `whatsapp_subscriptions` (`GUEST_PUBLIC` if unlinked, `REGISTERED_INVESTOR` if linked). Validates sectors/stages/invention visibility (`public_page` or `investor_digest`). |
| `manage_whatsapp_subscription` | `PUBLIC` | `READ_ONLY` *(user-initiated self-service)* | `{action: "LIST" \| "UPDATE_TOPICS" \| "UNSUBSCRIBE_ALL" \| "UNFOLLOW", subscription_id?: uuid, sectors?: string[], stages?: string[], keywords?: string[]}` | Lists, updates, or immediately deactivates WhatsApp subscriptions for the current conversation. |
| `start_whatsapp_account_link` | `PUBLIC` | `READ_ONLY` *(verification request)* | `{display_name: string, email: string, time_zone?: string}` | Invokes `IdentityService` 6-digit email verification code flow (10-min TTL, rate-limited, neutral non-enumerating message). Never asks for a password. Records `PENDING_VERIFICATION` in `whatsapp_account_links`. |
| `complete_whatsapp_account_link` | `PUBLIC` | `READ_ONLY` *(code verification)* | `{email: string, code: string (6 digits)}` | Verifies code through `IdentityService` (max 5 attempts), creates personal `mitra` account if new or resolves existing account, activates `whatsapp_account_links`, upgrades active WhatsApp subscriptions to `REGISTERED_INVESTOR`. |

### Flow 2 — Public Discovery, TKT Readiness, Documents & Pitching Scheduling

| Tool Name | Auth Level | Side Effect | Input Parameters | Behavior & Domain Authority |
|---|---|---|---|---|
| `search_public_innovations` | `PUBLIC` | `READ_ONLY` | `{query?: string, sector?: string, stage?: string, min_tkt?: int (1..9), limit?: int (1..5)}` | Queries `DiscoveryService` public projection (`search_documents`, `public_view` only). Sets `active_invention_id` when 1 exact match is selected. Labels demo items when `DEMO_MODE=true`. |
| `get_innovation_details` | `PUBLIC` | `READ_ONLY` | `{invention_id?: uuid}` *(defaults to `active_invention_id`)* | Reads public summary, sector, stage, public funding disclosure (preserving exact currency/subject/basis/period), public credit, and latest 3 published updates (`PortfolioService`). |
| `get_innovation_tkt_readiness` | `PUBLIC` *(richer facts for `REGISTERED_INVESTOR`)* | `READ_ONLY` | `{invention_id?: uuid}` | Reads `invention_readiness` (Spec 055) + published `invention_facts`. Returns `tkt_level` (1–9 or `null` → `"Belum ditentukan"`), official TKT meaning & group, owner note, `provenance: "SELF_DECLARED"`, `has_evidence` boolean, and current vs. planned fact breakdown. |
| `get_innovation_documents` | `REGISTERED_INVESTOR` *(guests get safe upgrade prompt)* | `READ_ONLY` | `{invention_id?: uuid}` | Evaluates live `Principal` via `DocumentService` + `policy.require`. Returns granted document titles, versions, review states, authenticated TemuRiset web URLs, and non-recallable-copy notice. If no active grant exists, returns only public `has_evidence` status and pitch-request guidance—never private file bytes or private filenames. |
| `get_pitch_schedule_context` | `REGISTERED_INVESTOR` | `READ_ONLY` | `{invention_id?: uuid}` | Resolves pitches between investor's `active_party_id` and the innovation via `PitchService` & `SchedulingService`. Returns pitch status, `next_action` (`app/discussion/service/next_action.py`), open `schedule_proposals` converted to investor timezone, and confirmed `meetings`. |
| `propose_meeting_slots` | `REGISTERED_INVESTOR` | `MUTATING` *(confirmation required)* | `{pitch_id: uuid, slots_iso: string[] (2..5), minutes: 30 \| 60, time_zone: string, agenda: string, link?: https_url, replaces_meeting_id?: uuid}` | Requires approved pitch + `schedule` capability. Pauses via `whatsapp_pending_confirmations`; on explicit user confirmation, executes `SchedulingService.create_proposal` with deterministic `Idempotency-Key` and `expected_version`. |
| `accept_meeting_slot` | `REGISTERED_INVESTOR` | `MUTATING` *(confirmation required)* | `{pitch_id: uuid, proposal_id: uuid, slot_id: uuid, expected_version: int}` | Requires approved pitch + `schedule` capability (cannot accept own proposal). Pauses via `whatsapp_pending_confirmations`; on confirmation, executes race-safe `SchedulingService.accept_slot` (handling `BOOKING_CONFLICT` cleanly without losing open slots). |

### Extensibility Tools (Built-in Meta-Tools)

| Tool Name | Auth Level | Side Effect | Input Parameters | Behavior |
|---|---|---|---|---|
| `read_skill` | `PUBLIC` | `READ_ONLY` | `{name: string}` | Loads full Markdown playbook from `app/whatsapp/skills/<name>/SKILL.md` on demand (progressive disclosure). |
| `run_approved_script` | `REGISTERED_INVESTOR` *(or per-script policy)* | Per-script (`READ_ONLY` \| `MUTATING`) | `{script_id: string, arguments: object}` | Invokes allowlisted script via `ScriptRunnerPort` with typed validation, scrubbed env, timeout, and output cap. |
| `mcp__<server>__<tool>` | Per-server policy | Defaults `MUTATING` unless allowlisted `READ_ONLY` | Dynamic JSON Schema from `list_tools` | Proxied via `McpClientPort` with per-call timeout and response sanitization. |
