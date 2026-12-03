# Research & Architecture Decisions: WhatsApp AI Assistant Milestone (`069`–`073`)

**Date**: 2026-12-03 | **Milestone Specs**: [069](spec.md) · [070](../070-whatsapp-agent-guardrails/spec.md) · [071](../071-whatsapp-onboarding-subscriptions/spec.md) · [072](../072-whatsapp-investor-concierge/spec.md) · [073](../073-whatsapp-extensible-capabilities/spec.md)

This document captures the shared architectural decisions for the five-spec WhatsApp AI Assistant milestone so each individual spec (`069`–`073`) remains concise, self-contained, and shippable as one PR.

## Decision 1: Decoupled Dockerized WhatsApp Gateway (Webhook + REST API) — *Spec 069*

- **Decision**: Run an open-source WhatsApp Web gateway as an isolated Docker service (primary adapter: **WAHA — WhatsApp HTTP API** on Compose profile `whatsapp`; secondary compatible target: **OpenWA Easy API**) communicating with `temuriset-api` solely over an HMAC-authenticated HTTP Webhook (inbound) and REST API (outbound) behind `WhatsAppGatewayPort`.
- **Rationale**: Keeps Node.js/Chromium out of `temuriset-api`, preserves WhatsApp Web pairing across API deploys, keeps Trivy CVE surface minimal, and makes promoting to official Meta WhatsApp Business Cloud API a single adapter swap.

## Decision 2: Feature Module `app/whatsapp/` Inside `temuriset-api` + Existing Postgres `app.worker` — *Spec 069*

- **Decision**: Build inside `applications/temuriset-api/app/whatsapp/` following Rule 005, using existing PostgreSQL 17 and `python -m app.worker` (`outbox_events` + `jobs` with `FOR UPDATE SKIP LOCKED`) for webhook debouncing, per-chat serialization, and proactive alert fan-out.
- **Rationale**: Obeys `docs/roadmap/architecture.md` (no Redis or extra microservice) and Principle 12 (One authority): domain tools call `IdentityService`, `PortfolioService`, `DiscoveryService`, `DocumentService`, `SubscriptionService`, `PitchService`, `SchedulingService`, and `app/access/service/policy.py` directly in-process.

## Decision 3: Provider-Neutral `LlmClientPort` + Thin Bounded Async Orchestrator — *Spec 070*

- **Decision**: Implement a thin typed async tool-calling loop (`AgentService`) over `LlmClientPort` using existing `httpx` (supporting OpenAI-compatible Chat Completions tool calling plus a deterministic `loopback-llm` test double).
- **Rationale**: Zero extra framework bloat; gives explicit auditable control over live authorization rechecks, mid-loop confirmation pauses, error sanitization, `max_steps=4`, `max_tokens=450`, and deterministic CI testing.

## Decision 4: Layered Token Efficiency, Hard Spend Caps & Two-Layer Query Scope Guardrails — *Spec 070*

- **Decision**: Enforce five layered controls in `ScopeGuardService`, `UsageService`, and `AgentService`:
  1. **Zero-LLM deterministic fast paths**: `STOP`/opt-out, explicit `YA`/`BATAL` replies to active pending confirmations, pure 6-digit email verification code replies during `AWAITING_EMAIL_CODE`, oversized input (`> 1,000` chars), unsupported media, and quota/cooldown refusals spend `0` LLM tokens.
  2. **Prompt & completion footprint caps**: `6`-turn (`~2,000`-token) rolling history window, auth-tier tool schema pruning (guests never load registered-investor schemas), compact tool outputs (`2–4 KiB` domain, `4–8 KiB` scripts/MCP), `max_tokens=450`, `max_steps=4`.
  3. **Postgres-backed usage quotas**: `20` turns/hr, `60` turns/day, `25,000` tokens/chat/day, and `500,000` global tokens/day recorded in `whatsapp_turn_usage`.
  4. **Two-layer scope restriction**: Pre-LLM jailbreak/size filter + 15-minute zero-LLM cooldown after `3` consecutive off-topic refusals, paired with a strict TemuRiset-only system prompt policy refusing general-purpose prompts concisely without invoking tools.
  5. **Low-cost default model pairing**: Configurable via `LLM_MODEL_ID` (e.g., Gemini Flash / GPT-4o-mini class models).

## Decision 5: Passwordless Account Linking, Privacy Encryption & Proactive Alert Safeguards — *Specs 069, 071*

- **Decision**:
  - Account linking & registration reuse `IdentityService` six-digit email OTP (Spec 006 / 067: 10-minute TTL, 5 attempts, neutral non-enumerating responses). Passwords added for web sign-in in Specs `065`–`066` are **never** requested or accepted over WhatsApp chat.
  - Chat JIDs are stored as keyed HMAC-SHA256 (`chat_jid_hmac`) for indexed lookups plus Fernet-encrypted (`chat_jid_encrypted`) via a dedicated `WHATSAPP_ENVELOPE_KEY`.
  - Proactive updates ("targeted broadcast") run via outbox consumer (`whatsapp.investor_alerts`), weekly digest job (`whatsapp.weekly_digest`), and operator-initiated `POST /api/v1/whatsapp/announcements` targeting **only** explicitly opted-in matching subscribers with live visibility rechecks, unique delivery dedup, 3/24h direct-alert cap, and paced outbound sends (`1.5 s`).

## Decision 6: Safe Script Runner, Progressive-Disclosure Skills & Official Python `mcp` SDK — *Spec 073*

- **Decision**:
  - **Skills (`SkillLoaderPort`)**: Validated `app/whatsapp/skills/<id>/SKILL.md` files with YAML frontmatter; only the compact index goes into the system prompt, and full playbooks load on demand via `read_skill(name)` with strict path-traversal rejection and `16 KiB` cap.
  - **Scripts (`ScriptRunnerPort`)**: Declarative allowlist manifest, Pydantic argument validation, `asyncio.create_subprocess_exec(sys.executable, ..., shell=False)`, scrubbed environment (zero secrets passed), `10 s` timeout, `8 KiB` stdout cap.
  - **MCP (`McpClientPort`)**: Add the official `mcp` Python SDK (`pyproject.toml`, introduced only in Spec `073`), defaulting to `Streamable HTTP` (opt-in `stdio`), per-server `allowed_tools`, `mcp__<server>__<tool>` namespacing, and defaulting external tools to `MUTATING` (requiring user confirmation) unless explicitly allowlisted `READ_ONLY`.

## Decision 7: Knowledge Base Deferral & Extension Seam — *Spec 073*

- **Decision**: Defer Knowledge Base ingestion, chunking, embeddings, and hybrid KB retrieval to a follow-up spec (`074+`). Preserve `ToolRegistry`'s uniform `ToolDefinition` contract so a future `search_knowledge_base` domain tool or `mcp__kb__search` MCP server plugs in without altering `069`–`072`.

## Decision 8: Split Into Five Independently Shippable Specs (`069`–`073`)

- **Decision**: Split the original monolithic `069-whatsapp-chatbot` proposal (9 tables, 14 tools, 12 error codes, 5 phases) into five Size S/M specs with sequential expand-only migrations starting after `main`'s current head `0034_innovator_profile_cv.py`:
  - `069-whatsapp-gateway-foundation` (migration `0035`, 3 tables)
  - `070-whatsapp-agent-guardrails` (migration `0036`, 3 tables)
  - `071-whatsapp-onboarding-subscriptions` (migration `0037`, 3 tables)
  - `072-whatsapp-investor-concierge` (no migration)
  - `073-whatsapp-extensible-capabilities` (no migration; can run in parallel with `071`–`072` after `070` merges)
- **Rationale**: Keeps each PR small, reviewable, independently testable, and aligned with `docs/roadmap/README.md` ("S up to a day, M up to three days... split anything larger").
