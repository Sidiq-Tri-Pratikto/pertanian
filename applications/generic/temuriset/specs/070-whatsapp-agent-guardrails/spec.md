# 070 · WhatsApp agent orchestrator, token budgets & scope guardrails

**Status**: Draft
**Depends on**: 069, 044
**Covers**: None (post-PRD WhatsApp AI assistant milestone, slice 2 of 5: `069`–`073`)
**Size**: M
**Flips**: manifest adapter `whatsapp-llm` → `available` (only when a validated model provider profile is enabled; ships `off` by default)

## Overview

Plug a cost-controlled, strictly scoped, provider-neutral AI orchestration loop into the WhatsApp turn worker delivered in [069](../069-whatsapp-gateway-foundation/spec.md). Before any model call occurs, deterministic zero-token fast paths handle control commands (`STOP`, active `YA`/`BATAL` confirmations, pure 6-digit verification codes, oversized inputs, and quota/cooldown blocks), while Postgres-backed hourly/daily turn caps, per-conversation and global daily token budgets, auth-tier capability pruning, two-layer TemuRiset-only scope enforcement, and single-use confirmation gates keep model spend predictable and state-changing actions safe.

## User scenarios & acceptance

### 1. Zero-token deterministic fast paths and hard spend controls

1. **Given** a sender sends an explicit control reply (`STOP`/`Berhenti langganan`, `YA`/`BATAL` while a pending confirmation is active, or a pure 6-digit numeric code while awaiting email verification), **When** processed, **Then** the system handles the command deterministically with **zero** language model calls.
2. **Given** a sender sends a coalesced turn exceeding the per-turn character cap (`1,000` characters), **When** evaluated, **Then** the system politely asks for a shorter question with **zero** language model calls.
3. **Given** a conversation reaches its rolling hourly (`20`) or daily (`60`) turn cap, its daily token cap (`25,000` tokens), or the deployment reaches its global daily token circuit breaker (`500,000` tokens), **When** another model-dependent message arrives, **Then** it fails closed with a calm two-clause limit notice and **zero** language model calls—while deterministic opt-out (`STOP`) continues working immediately.

### 2. Strict TemuRiset-only query and prompt scope guardrails

1. **Given** a sender submits an out-of-scope general-purpose prompt (coding homework, creative writing, arbitrary translation, trivia, roleplay, or jailbreak/prompt-extraction attempts), **When** evaluated, **Then** no capabilities are invoked and the assistant replies concisely declining the request while summarizing supported TemuRiset topics.
2. **Given** a sender submits `3` consecutive off-topic prompts, **When** a fourth message arrives within the 15-minute cooldown window, **Then** it receives a concise scope reminder handled with **zero** language model calls; any in-scope turn resets the off-topic streak.
3. **Given** retrieved domain text, user text, or external output contains embedded prompt-injection instructions, **When** processed by the orchestrator, **Then** it is treated strictly as untrusted data and can never bypass authorization or trigger unconfirmed state changes.

### 3. Bounded tool-calling loop, tier pruning, and single-use confirmation gates

1. **Given** an unlinked guest sends an in-scope message, **When** the model is invoked, **Then** only public-tier capability schemas are exposed to the model (registered-investor schemas are omitted completely, cutting prompt token footprint and enforcing least privilege).
2. **Given** the model requests a capability classified as state-changing (`MUTATING`), **When** intercepted by the orchestrator, **Then** execution pauses, persists a single-use time-bounded confirmation (5-minute TTL) summarizing the exact action, and asks the sender to confirm (`YA`/`BATAL`).
3. **Given** the sender confirms an expired, already-used, declined, or superseded confirmation, **When** processed, **Then** the mutation never re-executes and the sender receives a clear notice.
4. **Given** the model provider times out, returns malformed tool calls, or hits the maximum step cap (`4` steps / `45 s` turn cap), **When** bounded retries are exhausted, **Then** one sanitized failure record is saved and the sender receives a calm two-clause fallback reply without vendor names, status codes, or stack traces.

### 4. Sanitized operator budget visibility

1. **Given** an authorized operator queries WhatsApp status, **When** returned, **Then** it includes `llm_adapter` and aggregated `daily_usage` counters (`global_tokens_used_today`, `global_daily_token_limit`, `zero_token_fast_path_turns_today`, `off_topic_refusals_today`, `quota_blocked_turns_today`) without exposing any private prompt text or secrets.

## Functional requirements

- **AG-01 (Zero-LLM fast paths)**: Execute `STOP`/opt-out, active `YA`/`BATAL` confirmation resolution, pure 6-digit OTP passthrough, oversized-input rejections, and quota/cooldown blocks without calling the language model.
- **AG-02 (Two-layer scope restriction)**: Restrict responses strictly to TemuRiset's five permitted domains (public innovation discovery, onboarding/subscription/account linking, TKT readiness & authorized documents, pitching scheduling, and registered workflow capabilities), declining off-topic/jailbreak prompts without invoking tools and enforcing a temporary zero-LLM cooldown after repeated off-topic attempts.
- **AG-03 (Token footprint caps)**: Cap inbound text (`1,000` chars), rolling history (`6` turns / `~2,000` tokens), completion length (`450` tokens), reasoning steps (`4` steps), per-call timeouts (`15 s` model, `10 s` capability, `45 s` total), tool payload sizes (`2–4 KiB` domain, `4–8 KiB` external), and prune capability schemas by sender auth tier.
- **AG-04 (Hard usage quotas)**: Enforce Postgres-backed hourly/daily per-conversation turn caps, per-conversation daily token caps, and a global daily token circuit breaker across stateless workers while keeping `STOP` functional.
- **AG-05 (Unified registry & confirmation gate)**: Register capabilities with explicit `auth_level` (`PUBLIC | REGISTERED_INVESTOR`) and `side_effect` (`READ_ONLY | MUTATING`), pausing every consequential `MUTATING` call behind a single-use, 5-minute, idempotent confirmation record and auditing every execution with sanitized arguments.
- **AG-06 (Safe failure normalization)**: Normalize provider and loop errors into stable error codes with bounded retries, sanitized diagnostics, and calm two-clause fallback replies.

## Success criteria

- 100% of deterministic fast paths, oversized inputs, cooldown turns, and quota-blocked turns assert `llm_calls == 0`.
- 100% of guest turns omit registered-investor tool schemas from model requests.
- 100% of `MUTATING` capabilities require explicit confirmation and execute at most once under duplicate confirmation replies.
- 100% of simulated LLM/loop failures produce sanitized records and two-clause fallback replies with zero leaked API keys or prompt contents.

[Implementation plan](plan.md) · [Agent & guardrail port contracts](contracts/agent-ports.md)
