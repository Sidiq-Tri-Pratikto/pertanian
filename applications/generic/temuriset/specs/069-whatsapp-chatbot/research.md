# Research & Architecture Decisions: WhatsApp AI Assistant (`069-whatsapp-chatbot`)

**Branch**: `069-whatsapp-chatbot` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

## Decision 1: Decoupled Dockerized WhatsApp Gateway (Webhook + REST API)

- **Decision**: Run an open-source WhatsApp Web gateway as an isolated Docker service (primary reference adapter: **WAHA — WhatsApp HTTP API** on a dedicated Compose profile `whatsapp`; secondary compatible target: **OpenWA Easy API** `--webhook` mode) communicating with `temuriset-api` solely over an authenticated HTTP Webhook (inbound) and REST API (outbound) behind a narrow `WhatsAppGatewayPort` protocol.
- **Rationale**:
  - Matches the requested Option B architecture (separate Docker gateway + Python backend) without mixing a Node.js/Chromium runtime into `temuriset-api`.
  - Deploying or restarting `temuriset-api` or `app.worker` does not drop the WhatsApp Web pairing session.
  - Keeps Chromium/WhatsApp Web session storage isolated in its own non-root container and Docker network (`backend` + outbound gateway network), preventing container image bloat and Trivy CVE noise in `temuriset-api`'s Dockerfile.
  - Abstracting behind `WhatsAppGatewayPort` makes swapping between WAHA, OpenWA Easy API, Evolution API, or a future official Meta WhatsApp Business Cloud API a single adapter swap with zero changes to agent orchestration or domain services.
- **Alternatives considered**:
  - *Embedded Node.js library (`@open-wa/wa-automate` / `whatsapp-web.js` / Baileys) in a separate Node BFF*: Adds a second runtime/tooling ecosystem to maintain for business orchestration when TemuRiset's domain logic, authorization, and scripts are already Python 3.13.
  - *Official Meta WhatsApp Business Cloud API immediately*: Deferred out of Phase 1 to avoid business verification/template-approval delays during pilot validation, while preserving full adapter compatibility for later promotion.

## Decision 2: Feature Module `app/whatsapp/` Inside `temuriset-api` + Existing Postgres `app.worker`

- **Decision**: Implement the Python backend as a standard TemuRiset feature module (`applications/temuriset-api/app/whatsapp/`) following `.claude/rules/005-module-structure.md`, using TemuRiset's existing PostgreSQL 17 database and `python -m app.worker` (`outbox_events` + `jobs` with `FOR UPDATE SKIP LOCKED`) for webhook debouncing, per-conversation turn serialization, and proactive update fan-out.
- **Rationale**:
  - Directly obeys `docs/roadmap/architecture.md` ("One modular monolith API, one background worker from the same codebase, one Postgres database... There is no microservice, message broker or cache until a benchmark in 039 fails") and Constitution Principle 1 (KISS/YAGNI) & Principle 12 (One authority).
  - Eliminates the need for Redis/BullMQ/Celery: Postgres advisory/row locks (`SELECT ... FOR UPDATE SKIP LOCKED` on `whatsapp_conversations`) plus `jobs.run_after` natively provide stateless debounce coalescing, per-chat serialization, retries with exponential backoff, and outbox-driven proactive alerts across multiple stateless API/worker replicas.
  - Gives native domain tools direct in-process access to `IdentityService`, `PortfolioService`, `DiscoveryService`, `DocumentService`, `SubscriptionService`, `PitchService`, `SchedulingService`, and `app/access/service/policy.py` within the exact same transaction/authorization boundary—no duplicated business rules or internal HTTP token forwarding.
- **Alternatives considered**:
  - *Standalone Python microservice (`applications/temuriset-whatsapp-bot/`)*: Would require either duplicating authorization/data access or introducing service-to-service impersonation tokens for investor accounts, violating "One authority" and increasing deployment complexity prematurely.
  - *Redis + ARQ/Celery queue*: Unnecessary extra stateful infrastructure while Postgres `jobs` + `outbox_events` already handle async work cleanly in `app/worker/loop.py`.

## Decision 3: Provider-Neutral `LlmClientPort` + Thin Bounded Async Orchestrator (Over Existing `httpx`)

- **Decision**: Build a thin, fully typed, async multi-step tool-calling loop (`AgentService`, ~120 lines) over a provider-neutral `LlmClientPort` implemented with TemuRiset's already-installed `httpx` async client (supporting OpenAI-compatible Chat Completions tool calling—covering OpenAI, OpenRouter, LiteLLM, and Gemini's OpenAI-compatible endpoint—plus a deterministic `loopback-llm` contract double for local/CI tests).
- **Rationale**:
  - Obeys Constitution Dependencies rule ("Every new dependency is justified in its PR. Prefer the standard library and what is already installed") and keeps `temuriset-api`'s Trivy HIGH/CRITICAL image scan surface minimal.
  - Gives explicit, auditable control over every TemuRiset invariant: rechecking live authorization between tool calls (matching Spec 044), pausing mid-loop for explicit human confirmation on mutating tools, sanitizing diagnostics through `app/core/errors/sanitize.py`, normalizing provider failures through one `resolve_llm_error()` resolver (EH-01..EH-13), enforcing hard `max_steps` / wall-clock / per-call timeouts, and deterministic testing with zero network egress.
  - Follows the exact gated-adapter convention established by Spec 044 (`SUMMARY_ADAPTER=off | local-relay`).
- **Alternatives considered**:
  - *`pydantic-ai`*: Strong ergonomic option with built-in tool loops and MCP support; viable future drop-in adapter behind `LlmClientPort` if multi-provider native features (e.g., Anthropic prompt caching or structured multimodal streaming) are later needed, but adds a larger transitive dependency tree than needed for Phase 1's text tool loop.
  - *`langgraph` / `google-adk`*: Heavier abstraction surface than needed for a bounded 5-step tool loop with explicit confirmation state persisted in PostgreSQL.

## Decision 4: Official Python `mcp` SDK for External Capability Providers

- **Decision**: Add the official Model Context Protocol Python SDK (`mcp`) as the one new external Python dependency in `temuriset-api/pyproject.toml`, wrapped behind `McpClientPort` (`app/whatsapp/service/mcp_service.py`). Default transport is **Streamable HTTP** (`https://` or validated loopback/Docker internal URL); `stdio` transport is opt-in only for explicitly configured local servers.
- **Rationale**:
  - MCP is a standardized JSON-RPC protocol with session negotiation, tool schema discovery (`list_tools`), and tool execution (`call_tool`); using the official `mcp` SDK avoids hand-rolling protocol framing while keeping server connectivity isolated behind one port and one error resolver.
  - All discovered MCP tools are namespaced (`mcp__<server_id>__<tool_name>`), filtered against a per-server tool allowlist, classified as `read_only` or `mutating` (defaulting to `mutating` unless explicitly allowlisted as `read_only` so unknown external tools never run unconfirmed!), and bounded by per-call timeout and response byte cap.
- **Alternatives considered**:
  - *Custom JSON-RPC client over `httpx`*: Fragile against MCP transport evolution (Streamable HTTP session headers, pagination, capability negotiation).

## Decision 5: Safe Script Runner & Progressive-Disclosure Markdown Skills

- **Decision**:
  - **Approved Scripts (`ScriptRunnerPort`)**: Scripts are registered in an immutable declarative manifest (`app/whatsapp/scripts/registry.py` or validated config manifest) with explicit Pydantic input schema, script path pinned inside an allowlisted directory, `side_effect` classification, timeout (default 10s), and stdout cap (default 8 KiB). Execution uses `asyncio.create_subprocess_exec(sys.executable, str(resolved_script), ..., shell=False)` with a scrubbed environment (passing ONLY explicit non-secret variables—never `DATABASE_URL`, LLM keys, webhook secrets, or Fernet keys!).
  - **Markdown Skills (`SkillLoaderPort`)**: Stored as validated `SKILL.md` files under `applications/temuriset-api/app/whatsapp/skills/<skill-id>/SKILL.md` with YAML frontmatter (`name`, `description`). Only the compact skill index (`name: description`) is injected into the system prompt; the full instructions are loaded on demand via the `read_skill(name)` tool with strict path-traversal validation (`^[a-z0-9][a-z0-9-]{0,63}$`). Initial built-in skills encode TemuRiset playbooks: `investor-onboarding`, `tkt-readiness-guide`, and `pitch-scheduling-guide`.
- **Rationale**:
  - Satisfies Constitution security rules (no arbitrary shell execution, no secret leakage to child processes, non-blocking async I/O) and keeps system prompt token usage small via progressive disclosure.
- **Alternatives considered**:
  - *Generic bash execution tool*: Unacceptable security blast radius on a WhatsApp-connected agent.
  - *Injecting all skill bodies into every system prompt*: Wastes context tokens and dilutes prompt adherence as skills grow.

## Decision 6: Passwordless Account Linking, Privacy, and Proactive Alert Controls

- **Decision**:
  - **Account linking & registration**: Reuse `IdentityService` six-digit email verification codes (Spec 006: 10-minute TTL, 5 attempts, per-email and per-chat rate limits, neutral non-enumerating response). Never ask for passwords in WhatsApp. Once verified, bind `(conversation_id -> account_id, active_party_id)` in `whatsapp_account_links`. On every subsequent registered-investor tool call, re-resolve the live `Principal` and check `app/access/service/policy.py`—if the account is suspended or membership revoked, access immediately drops.
  - **PII & Secret Protection**: Store raw WhatsApp chat JIDs/phone numbers encrypted via `app/core/secret_envelope.py` (dedicated `WHATSAPP_ENVELOPE_KEY` Fernet key, validated distinct from email/calendar keys) beside a keyed HMAC-SHA256 lookup hash (`chat_jid_hmac`) for O(1) indexed lookup without storing searchable plaintext phone numbers in logs or indexes. Extend `app/core/errors/sanitize.py` markers to redact `phone`, `chat_id`, `chat_jid`, `sender`, `webhook_secret`, and WhatsApp JID patterns (`@c.us`, `@s.whatsapp.net`, `@g.us`).
  - **Proactive Updates ("Targeted Broadcast")**: Implemented via an idempotent outbox consumer (`whatsapp.investor_alerts` on `invention.published`, `invention.digest_enabled`, `invention.update_published`), a self-renewing weekly digest worker job (`whatsapp.weekly_digest`, Monday 09:00 Asia/Jakarta), and an operator-scoped `POST /api/v1/whatsapp/announcements` endpoint that enqueues a `whatsapp.targeted_broadcast` job targeting **only explicitly opted-in subscribers matching the innovation/criteria**. Rechecks live publication, suspension, and opt-out status right before each gateway call, enforces unique `(subscription_id, invention_id, event_type)` deduplication, enforces the Spec 046 cap of max 3 direct alerts per subscriber per 24 hours, and paces outbound gateway sends (configurable delay, default 1.5s) to stay safe with unofficial WhatsApp Web rate limits.
- **Rationale**:
  - Fully harmonizes the user's product vision (guest vs registered onboarding, targeted updates, TKT/document Q&A, pitching scheduling) with TemuRiset Constitution Principles 5–12 and Specs 006, 010, 028, 046, 051–055.

## Decision 7: Knowledge Base Deferral & Extension Seam

- **Decision**: Defer Knowledge Base ingestion, chunking, embeddings, and hybrid search to a future specification (e.g., `070-whatsapp-knowledge-base`). Keep `ToolRegistry` cleanly decoupled from tool sources so a future `search_knowledge_base` domain tool or external Knowledge Base MCP server registers via the exact same `ToolDefinition` contract without modifying `AgentService`, webhook handling, or gateway adapters.
- **Rationale**: Follows YAGNI and the explicit user directive ("KB nya nanti saja") while guaranteeing zero throwaway work when Knowledge Base support is added later.

## Decision 8: Token Efficiency, Hard Spend Caps & Two-Layer Query Scope Guardrails

- **Decision**: Prevent runaway LLM costs and off-topic chatbot abuse through five layered controls enforced inside `ScopeGuardService`, `UsageService`, and `AgentService`:
  1. **Zero-LLM deterministic fast paths**: Handle `STOP`/`Berhenti langganan` opt-outs, explicit `YA`/`BATAL` replies to active pending confirmations, pure 6-digit email verification code replies during `AWAITING_EMAIL_CODE`, oversized message rejections (`> 1,000` chars), unsupported media notices, and quota/cooldown refusals directly in Python with **zero** LLM tokens spent.
  2. **Prompt & completion footprint caps**: Bound rolling conversation history to `6` turns (`~2,000` history tokens), rely on compact structured state (`active_invention_id`, `onboarding_state`) instead of long transcripts, prune tool JSON schemas by sender tier (guests never send registered-only schemas—saving >50% of tool-definition prompt tokens), cap tool responses (`2–4 KiB` domain, `4–8 KiB` scripts/MCP), cap `max_tokens = 450` per LLM call, and limit reasoning loops to `max_steps = 4`.
  3. **Hard Postgres-backed usage quotas**: Track `prompt_tokens`, `completion_tokens`, and `total_tokens` per turn in `whatsapp_turn_usage`; enforce per-conversation hourly (`20`) and daily (`60`) LLM turn caps, per-conversation daily token cap (`25,000` tokens/day), and a global daily token circuit breaker (`500,000` tokens/day) across all stateless workers.
  4. **Two-layer query/prompt scope restriction**:
     - *Layer 1 (Zero-token pre-LLM guard)*: Rejects paste bombs, obvious prompt-injection/jailbreak probes, and enforces a 15-minute cooldown after `3` consecutive off-topic refusals.
     - *Layer 2 (Strict system-prompt scope policy)*: Explicitly constrains the assistant to the 5 TemuRiset domains (public innovation discovery, onboarding/subscription/account linking, TKT readiness & authorized documents, pitching scheduling, and registered TemuRiset workflow capabilities), refusing general-purpose prompts (coding, essays, trivia, unrelated translation, roleplay) concisely in 1–2 sentences without invoking any tools.
  5. **Low-cost default model pairing**: Because `LlmClientPort` is provider-neutral, deployments should select fast, low-cost tool-calling models (e.g., Gemini Flash / GPT-4o-mini class models) via `LLM_MODEL_ID` while keeping identical safety bounds.
- **Rationale**: Without deterministic fast paths, tier-based tool pruning, hard token caps, and strict off-topic refusal, a public or pilot WhatsApp number can quickly incur unexpected API bills from long chats, repeated prompts, or users treating the bot as a free general-purpose AI.
- **Alternatives considered**:
  - *Calling a separate classifier LLM on every message*: Doubles latency and still consumes tokens on trivial commands (`STOP`, `YA`, 6-digit OTPs) and repeated spam; zero-token deterministic pre-filtering + concise in-loop scope refusal + cooldown achieves stronger cost control with half the calls.
