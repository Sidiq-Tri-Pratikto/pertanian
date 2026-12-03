# 071 · WhatsApp investor onboarding, account linking & proactive alerts

**Status**: Draft
**Depends on**: 070, 009, 018, 046, 051, 052, 053, 065, 067
**Covers**: None (post-PRD WhatsApp AI assistant milestone, slice 3 of 5: `069`–`073`)
**Size**: M
**Flips**: none (uses the gated `whatsapp-chatbot` and `whatsapp-llm` adapters from `069`–`070`)

## Overview

Deliver the first end-to-end investor value on WhatsApp: conversational subscription onboarding (guest public-only vs. email-verified TemuRiset investor account linking without passwords) and proactive, preference-matched product updates with live visibility rechecks, deduplication, daily alert caps, and instant zero-token `STOP` opt-out.

## User scenarios & acceptance

### 1. Conversational guest vs. registered investor onboarding (no passwords in chat)

An investor messages WhatsApp asking for TemuRiset product updates.

1. **Given** an unlinked WhatsApp sender asks to subscribe to TemuRiset product updates, **When** the assistant responds, **Then** it clearly asks whether they want to register/link an account first or continue as a guest—explaining that registered accounts unlock authorized document visibility, deeper TKT details, and pitching scheduling, while guests receive public updates only.
2. **Given** the sender chooses the guest path, **When** they supply preferred public topics (sectors, stages, up to 5 keywords) or specific published innovation(s) and confirm opt-in, **Then** a public-only WhatsApp subscription is activated, summarized clearly, and explains how to change topics or send `STOP` anytime.
3. **Given** the sender chooses to register or link an investor account, **When** they provide their display name and email address, **Then** the assistant triggers TemuRiset's six-digit email verification code (never asking for a password in chat, even though web sign-in supports passwords per `065`–`066`), verifies the code when the sender replies (handled via Slice `070`'s zero-LLM fast path for pure 6-digit replies), creates or links the verified investor account, and upgrades their WhatsApp subscription tier automatically.
4. **Given** an already-registered email is entered during WhatsApp onboarding, **When** verification is requested, **Then** the assistant returns the same neutral non-enumerating prompt (never revealing whether an account already exists) and links the account only after the 6-digit code is verified (10-minute TTL, max 5 attempts, rate-limited).
5. **Given** any subscribed sender sends `"STOP"` or `"Berhenti langganan"`, **When** processed, **Then** all active WhatsApp subscriptions for that chat are immediately deactivated with **zero** model calls and no further proactive updates are sent.

### 2. Proactive targeted product updates to opted-in subscribers

1. **Given** an opted-in registered investor subscribed to sector "Air dan sanitasi" and stage "Prototipe", **When** a matching innovation is published with owner-enabled investor news (`investor_digest`), **Then** one personalized WhatsApp update is delivered stating the innovation title, short summary, public TKT level (if declared), public creator credit, match reason, and follow-up prompts, while setting the chat's active innovation context for immediate replies.
2. **Given** an opted-in guest following a specific innovation, **When** a public progress update is published while its public page is enabled, **Then** the guest receives a concise public-only WhatsApp update containing only publicly disclosed fields.
3. **Given** an innovation without owner-enabled investor news, or one that is archived, suspended, or still a draft, **When** matching subscribers exist, **Then** zero proactive WhatsApp updates are sent.
4. **Given** more than three matching innovations occur for one subscriber within 24 hours, **When** the fourth match arrives, **Then** immediate alerts respect the 3-per-24-hour direct-alert cap and defer overflow to the weekly digest; each innovation/update event is delivered at most once per subscriber.
5. **Given** an authorized operator triggers a targeted announcement for one eligible published innovation, **When** dispatched, **Then** only explicitly opted-in matching subscribers receive it after live visibility rechecks; unsolicited broadcasts to non-opted-in numbers are strictly prevented.
6. **Given** the deployment runs in demonstration mode, **When** proactive alerts are sent, **Then** demonstration innovations are clearly labelled as demo data.

## Functional requirements

- **OB-01 (Conversational choice)**: Guide unlinked investors through the guest vs. registered investor choice and complete onboarding inside WhatsApp.
- **OB-02 (Guest subscriptions)**: Support topic (`sectors`, `stages`, ≤ 5 `keywords`) and `FOLLOW_INVENTION` subscriptions with explicit opt-in consent, strict public-only visibility, self-service updates, and instant zero-LLM `STOP` opt-out.
- **OB-03 (Passwordless account linking)**: Register or link investor accounts strictly via TemuRiset's six-digit email OTP flow (`IdentityService`), enforcing 10-minute expiry, 5-attempt lockout, rate limits, neutral non-enumerating responses, and live authorization rechecks on every subsequent registered action.
- **OB-04 (Proactive alert pipeline)**: Dispatch proactive updates only for explicitly opted-in matching subscribers across newly eligible innovations, followed innovation updates, and operator-triggered targeted announcements, rechecking live publication, suspension, and opt-out state immediately before delivery.
- **OB-05 (Anti-spam & deduplication)**: Enforce unique delivery deduplication per `(subscription, innovation, event)`, max 3 direct alerts per subscriber per 24 hours (overflow to Monday 09:00 WIB weekly digest), transparent match-reason wording, and paced outbound gateway sends.
- **OB-06 (Privacy erasure)**: Erase encrypted WhatsApp message payloads and revoke links when a linked TemuRiset account completes a privacy deletion request (Spec `034`).

## Success criteria

- 100% of onboarding flows complete guest subscription or passwordless email-OTP account linking within 3 minutes with zero passwords requested in chat.
- 100% of proactive updates deliver only to matching opted-in subscribers for live-visible innovations, enforce the 3/24h cap and unique deduplication, and halt immediately on zero-LLM `STOP`.
- Non-operators and unauthorized parties receive `401`/`403`/`404` on `POST /api/v1/whatsapp/announcements`.

[Implementation plan](plan.md) · [Announcements API contract](contracts/announcements-api.yaml)
