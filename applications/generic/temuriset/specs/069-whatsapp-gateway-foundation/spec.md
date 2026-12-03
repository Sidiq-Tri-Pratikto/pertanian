# 069 · WhatsApp gateway foundation & webhook boundary

**Status**: Draft
**Depends on**: 004, 005, 006, 007, 050
**Covers**: None (post-PRD WhatsApp AI assistant milestone, slice 1 of 5: `069`–`073`)
**Size**: M
**Flips**: manifest adapter `whatsapp-chatbot` → `available` (only when a validated gateway profile is enabled; ships `off` by default)

## Overview

Establish the gated, secure messaging channel boundary between an isolated external WhatsApp gateway and TemuRiset's backend. This first slice ships the default-off channel configuration, webhook authenticity verification, inbound access governance (restricted pilot allowlist or open investor intake), message deduplication, rapid-bubble coalescing (debouncing), per-conversation serialized turn processing, WhatsApp-safe formatting/chunking, unsupported-media handling, and operator allowlist & sanitized status views—without coupling to an AI model yet.

## User scenarios & acceptance

### 1. Secure, default-off webhook boundary and access governance

An operator controls whether the WhatsApp channel is enabled and who may message it during pilot rollouts.

1. **Given** the WhatsApp channel is disabled (`off`, default), **When** an inbound webhook arrives or status is queried, **Then** the request is refused without persisting messages or calling external services, and status reports the channel as disabled.
2. **Given** an inbound webhook request has a missing, expired, or invalid authenticity signature, **When** received, **Then** it is rejected immediately (`401`) before parsing or persisting message content.
3. **Given** restricted allowlist mode is active (pilot/staging default), **When** a message arrives from a non-allowlisted sender or an unpermitted group chat, **Then** no turn job runs and only sanitized metadata is recorded.
4. **Given** an authorized operator adds, lists, or revokes a pilot sender on the allowlist, **When** queried, **Then** responses show only masked identifiers (never raw phone numbers or secrets), enforce optimistic concurrency (`expected_version`), and deny non-operators (`401`/`403`/`404`).

### 2. Reliable inbound coalescing, deduplication, and readable replies

Investors often send multiple short WhatsApp bubbles in quick succession or trigger gateway retries.

1. **Given** the gateway replays an inbound event with the same external message identifier, **When** received, **Then** it is deduplicated idempotently and never triggers duplicate processing or duplicate replies.
2. **Given** a sender sends multiple short text messages within the debounce window (2–3 seconds), **When** processed, **Then** they are coalesced into one logical turn serialized per conversation across stateless instances.
3. **Given** a message arrives while a prior turn for the same conversation is still executing, **When** queued, **Then** it waits cleanly for the next serialized turn without racing or corrupting state.
4. **Given** a sender sends unsupported media (voice note, image, sticker, location pin, or file attachment), **When** received, **Then** the system sends a polite text-only notice in the conversation language (Indonesian by default, or English when the sender writes in English).
5. **Given** an outbound reply exceeds comfortable WhatsApp readability length, **When** sent, **Then** it splits cleanly at paragraph or sentence boundaries into ordered messages, with best-effort typing presence during processing.

### 3. Sanitized operational visibility and safe degradation

1. **Given** an authorized operator inspects WhatsApp channel status, **When** queried, **Then** it reports adapter mode, access mode, and gateway reachability with zero secrets, phone numbers, or raw message text.
2. **Given** the external WhatsApp gateway times out or returns 5xx errors, **When** retries are exhausted, **Then** one sanitized failure record is stored with a traceable reference identifier and zero leaked phone numbers or gateway tokens.

## Functional requirements

- **WA-01 (Authenticity)**: Reject any inbound webhook failing HMAC authenticity verification before parsing or persisting payload data.
- **WA-02 (Default-off & startup validation)**: Ship disabled (`off`) by default; validate gateway URL, webhook secret, dedicated encryption key, and access mode at startup before serving traffic.
- **WA-03 (Access modes)**: Support `allowlist` (default for pilot/dev) and `open_investor_intake`, ignoring group chats unless explicitly allowlisted.
- **WA-04 (Deduplication)**: Deduplicate inbound events by `(gateway_session, external_message_id)`.
- **WA-05 (Debouncing & serialization)**: Coalesce rapid consecutive bubbles per chat within a configurable debounce window and serialize turn execution per conversation across stateless workers.
- **WA-06 (Protected persistence)**: Persist conversation threads and bounded messages with encrypted sender JIDs and encrypted message bodies; never write plaintext phone numbers, JIDs, or message contents to logs, indexes, or audit records.
- **WA-07 (Formatting & presence)**: Show best-effort typing presence, reply in natural Indonesian by default (adapting to English when the sender writes English), chunk long replies cleanly, and send a polite text-only notice for unsupported media.
- **WA-08 (Operator controls)**: Provide operator-guarded status and allowlist management endpoints with masked identifiers and two-party/non-operator isolation.

## Edge cases & out of scope

- **Edge cases**: Gateway webhook retries, simultaneous bubbles during an active worker turn, unsupported media attachments, gateway outages during typing/read-receipt calls (must stay non-fatal), and synthetic secret injection in error boundaries.
- **Out of scope for 069** (delivered in subsequent slices): LLM orchestration, token budgets, and query scope guardrails ([070](../070-whatsapp-agent-guardrails/spec.md)); investor onboarding, email OTP linking, and proactive alerts ([071](../071-whatsapp-onboarding-subscriptions/spec.md)); TKT/document Q&A and pitching scheduling ([072](../072-whatsapp-investor-concierge/spec.md)); skills, scripts, and MCP providers ([073](../073-whatsapp-extensible-capabilities/spec.md)); Knowledge Base / RAG (deferred).

## Success criteria

- 100% of unauthenticated webhooks and unauthorized restricted-mode senders are rejected without invoking downstream handlers.
- Inbound webhook acknowledgment completes in `< 500 ms` p95 by decoupling turn processing into the background worker.
- 0 leaked synthetic secrets, webhook keys, or phone JIDs across all failure-path and privacy tests.
- All automated tests pass with zero external network traffic via a local loopback gateway double.

[Implementation plan](plan.md) · [Milestone architecture decisions](research.md) · [Validation quickstart](quickstart.md)
