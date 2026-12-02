# Feature Specification: WhatsApp AI Assistant for TemuRiset Investors

**Feature Branch**: `069-whatsapp-chatbot`
**Created**: 2026-12-02
**Status**: Draft
**Depends on**: 004, 005, 006, 007, 009, 010, 018, 023, 025, 027, 028, 044, 046, 050, 051, 052, 053, 055
**Covers**: None (post-PRD conversational channel extension; WhatsApp AI assistant)
**Size**: L
**Flips**: manifest adapter `whatsapp-chatbot` → `available` (only when a validated gateway and model provider profile are enabled; ships `off` by default)

## Overview

Investors exploring Indonesian research innovations often prefer messaging on WhatsApp rather than repeatedly checking a web portal or inbox. This feature introduces a gated, AI-powered WhatsApp assistant for TemuRiset that turns WhatsApp into an interactive, permission-aware concierge backed by an extensible orchestration loop (TemuRiset domain capabilities, approved automation scripts, on-demand instructional skills, and external capability providers).

The assistant serves two primary investor journeys:

1. **Frictionless WhatsApp subscription and onboarding**: An investor messages WhatsApp to subscribe to TemuRiset product updates. The assistant asks whether they want to register or link a TemuRiset account first—explaining that registered accounts unlock richer product updates, authorized document access, TKT readiness details, and pitching scheduling, while guests receive public updates only—and then completes the chosen onboarding and subscription flow end-to-end in chat.
2. **Proactive targeted product updates and interactive investor concierge**: For opted-in registered investors, the assistant delivers targeted updates about matching or followed innovations and handles natural follow-up conversations—answering questions on document availability and TKT readiness completeness, and coordinating pitching/meeting scheduling directly through chat while enforcing TemuRiset's authorization, deliberate-disclosure, and race-safe booking rules.

A dedicated Knowledge Base / retrieval-augmented document store is intentionally deferred to a subsequent specification; the assistant's capability registry is designed so a Knowledge Base lookup capability can be attached later without changing the messaging boundary or orchestration workflow.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Conversational Subscription and Guest vs. Account Onboarding via WhatsApp (Priority: P1)

An investor sends a WhatsApp message asking to receive updates about TemuRiset innovations. The assistant greets them in natural Indonesian (or English if the sender writes in English), explains the difference between subscribing as a guest versus registering/linking a TemuRiset investor account, asks which path they prefer, and completes the entire setup inside the WhatsApp conversation.

**Why this priority**: Onboarding and subscription capture is the entry point into the WhatsApp channel and establishes whether the sender operates with public-only guest access or verified investor account privileges.

**Independent Test**: Initiate two separate WhatsApp chats from new test numbers. Complete one as a guest subscribing to public updates for a sector or specific innovation, and complete the other by registering/linking an investor account via email verification code and subscribing to matching updates. Verify both subscriptions are persisted with explicit consent, guest access stays public-only, and no password is ever requested in chat.

**Acceptance Scenarios**:

1. **Given** an unlinked WhatsApp sender asks to subscribe to TemuRiset product updates, **When** the assistant responds, **Then** it clearly asks whether they want to register/link an account first or continue without an account, explaining that registered accounts unlock authorized document visibility, deeper product/TKT details, and meeting scheduling, while guests receive public updates only.
2. **Given** the sender chooses to continue without an account (guest path), **When** they provide their preferred public topics (sectors, stages, up to five keywords) or specific published innovation(s) and confirm opt-in, **Then** the assistant activates a public-only WhatsApp subscription, summarizes what updates they will receive, and explains how to change topics or unsubscribe at any time via chat.
3. **Given** the sender chooses to register or link an investor account, **When** they provide their display name and email address, **Then** the assistant triggers a six-digit email verification code (never asking for a password in WhatsApp), verifies the code when the sender replies with it, creates or links their verified investor account to the WhatsApp chat, and completes their subscription preferences automatically.
4. **Given** an email address that already has a TemuRiset account is entered during WhatsApp onboarding, **When** the verification code is requested, **Then** the assistant gives the same neutral verification prompt (never revealing whether the email was already registered) and links the existing account only after the six-digit code is verified.
5. **Given** a subscribed sender (guest or registered) sends an opt-out request such as "Berhenti langganan" or "STOP", **When** processed, **Then** their WhatsApp subscription is immediately deactivated and no further proactive updates are sent to that chat.

---

### User Story 2 - Proactive Targeted Product Updates to Opted-In Investors (Priority: P1)

When a published innovation with owner-enabled investor news matches a subscribed investor's interests, when a followed innovation publishes a public progress update, or when an authorized operator triggers a targeted product announcement for matching opted-in subscribers, the assistant delivers a concise, personalized WhatsApp update explaining why the investor received it and sets conversational context so the investor can reply immediately with questions.

**Why this priority**: Proactive, preference-matched WhatsApp updates keep investors engaged with relevant TemuRiset innovations and naturally initiate follow-up due-diligence and pitching conversations.

**Independent Test**: Configure one registered investor subscribed to a sector/stage and one guest following a specific innovation. Publish a matching innovation with investor news enabled and publish an innovation update. Verify each opted-in recipient receives exactly one personalized WhatsApp message stating the match reason, non-opted-in or unsubscribed chats receive nothing, unpublished/opt-out inventions are never sent, and replying directly to the alert resolves the referenced innovation automatically.

**Acceptance Scenarios**:

1. **Given** an opted-in registered investor subscribed to sector "Air dan sanitasi" and stage "Prototipe", **When** an innovation matching those criteria is published with investor news enabled, **Then** the assistant sends one targeted WhatsApp update containing the innovation title, short summary, public TKT level (if declared), inventor public credit, match reason, and follow-up prompts (e.g., ask about TKT/documents or schedule pitching).
2. **Given** an opted-in guest following a specific innovation, **When** the managing party publishes a new public progress update on that innovation while its public page is enabled, **Then** the guest receives a concise public-only WhatsApp update containing only publicly disclosed fields and no private facts or documents.
3. **Given** an innovation whose managing party has NOT enabled investor news (or whose listing is archived, suspended, or still a draft), **When** matching subscribers exist, **Then** no proactive WhatsApp update is sent.
4. **Given** more than three matching innovations occur for one subscriber within 24 hours, **When** the fourth match arrives, **Then** immediate WhatsApp alerts respect the per-subscriber daily cap and defer overflow items to a scheduled digest so subscribers are never spammed; each innovation update is delivered at most once per subscriber.
5. **Given** a targeted announcement is triggered by an authorized operator for a specific published innovation, **When** dispatched, **Then** only opted-in subscribers whose active preferences match the announcement criteria receive it, with live visibility rechecked immediately before delivery; unsolicited broadcasts to non-opted-in numbers are strictly prevented.

---

### User Story 3 - Interactive Investor Q&A on Documents, TKT Completeness, and Extensible Capabilities (Priority: P2)

An investor replies to an update or messages the assistant to inspect an innovation's TKT (Tingkat Kesiapterapan Teknologi) completeness, ask about supporting documents, search published innovations, or invoke extended workflow capabilities (approved automation scripts, on-demand instructional skills, and connected external tool providers).

**Why this priority**: Turning one-way alerts into two-way due-diligence conversations—backed by a general, extensible capability loop—delivers immediate utility to investors while establishing the reusable tool/skill/MCP foundation.

**Independent Test**: As both a registered investor (with and without an active document grant) and a guest, ask the assistant about a specific innovation's TKT level, completeness, and documents, and trigger one approved script, one instructional skill, and one synthetic external tool provider. Verify strict disclosure boundaries, honest unknown reporting, bounded multi-step execution, and zero data leakage.

**Acceptance Scenarios**:

1. **Given** a registered investor asks about an innovation's TKT completeness (e.g., "Kelengkapan TKT-nya gimana?"), **When** the assistant queries TemuRiset readiness data, **Then** it replies with the declared TKT level (1–9), its official meaning and readiness group, the innovator's note, self-declared provenance, whether supporting TKT evidence has been attached, and current versus planned facts; if TKT is not declared, it reports "Belum ditentukan" (unknown) rather than zero or failure.
2. **Given** a registered investor WITH an active document grant for a submitted pitch asks about documents, **When** the assistant checks authorized documents, **Then** it lists the granted document titles, versions, and review states along with an authenticated TemuRiset link to retrieve them, stating plainly that downloaded copies cannot be recalled if access is later revoked—and never sends private document files directly over WhatsApp.
3. **Given** a registered investor WITHOUT an active document grant (or a guest) asks to see an innovation's private documents, **When** the assistant evaluates access, **Then** private file contents and private filenames are never exposed; a registered investor is informed only of publicly permitted metadata and how to request access through pitching, while a guest is reminded that document access requires registering an investor account and innovator disclosure.
4. **Given** an approved instructional skill exists in the skill catalog, **When** a conversation matches that skill's guidance (such as onboarding steps, TKT rubric explanation, or pitching preparation), **Then** the assistant loads the full skill document on demand rather than loading all skills on every turn.
5. **Given** an approved automation script or connected external capability provider (MCP server) is registered and enabled, **When** the model invokes a permitted capability with valid inputs, **Then** the system executes it within strict timeouts and output limits and synthesizes the result into the WhatsApp reply; unregistered scripts or invalid arguments are refused safely.

---

### User Story 4 - Conversational Pitching and Meeting Scheduling via WhatsApp (Priority: P2)

A registered investor tells the assistant on WhatsApp that they want to schedule a pitching or discussion session for an innovation. The assistant inspects their authorized pitch and scheduling state, gathers meeting preferences conversationally, confirms the exact details explicitly with the investor, and executes race-safe meeting scheduling—or guides the investor clearly when no approved pitch exists yet.

**Why this priority**: Allowing investors to move smoothly from discovering an innovation on WhatsApp to booking a pitching session removes friction in the core TemuRiset collaboration funnel while preserving TemuRiset's race-safe booking and disclosure guarantees.

**Independent Test**: As a verified registered investor with an approved pitch, chat with the assistant to propose two 30-minute meeting slots (and separately to accept an open innovator proposal). Verify explicit confirmation is required before booking, duplicate confirmation replies do not double-book, overlapping slots return a recoverable conflict notice keeping other slots intact, and a request on an innovation without an approved pitch gives an honest status and authenticated workspace link rather than bypassing pitch rules.

**Acceptance Scenarios**:

1. **Given** a registered investor with scheduling capability on an approved pitch asks to schedule a pitching session (e.g., "Jadwalin pitching Kamis jam 10 atau Jumat jam 14 WIB"), **When** the assistant gathers 2–5 valid future slots (30 or 60 minutes), timezone, agenda, and optional meeting link, **Then** it summarizes the exact proposal in the investor's timezone (WIB/WITA/WIT or account timezone) and asks for explicit confirmation before creating the proposal.
2. **Given** the investor explicitly confirms a pending proposal or slot acceptance within the confirmation expiry window, **When** the assistant commits the scheduling action, **Then** the action executes idempotently through TemuRiset's race-safe scheduling rules, notifies the counterpart via TemuRiset's existing notification pipeline, and replies with the confirmed schedule details.
3. **Given** an open schedule proposal from the innovator already exists on the approved pitch, **When** the investor asks to schedule or accepts a slot via WhatsApp, **Then** the assistant displays the available slots converted to the investor's timezone, confirms the chosen slot, and books it; if a booking conflict occurs, the assistant reports the conflict clearly and keeps the remaining open slots available.
4. **Given** a registered investor asks to schedule pitching for an innovation that does NOT yet have an approved pitch with their party, **When** the assistant checks pitch state, **Then** it never creates an unauthorized booking; instead it reports any pending pitch awaiting review/approval or provides an authenticated deep link to the innovation and investor workspace to initiate the TemuRiset pitching flow.
5. **Given** an unregistered guest asks to schedule a pitching session, **When** processed, **Then** the assistant explains that pitching scheduling requires a verified TemuRiset investor account and offers to start account registration right in WhatsApp.

---

### User Story 5 - Access Governance, Query Scope & Token Controls, Privacy Safeguards, and Graceful Degradation (Priority: P3)

Operators control whether the WhatsApp assistant is enabled, restrict conversations strictly to TemuRiset-related queries, enforce hard usage and token budgets so model costs stay predictable, monitor gateway and budget readiness without viewing private messages or secrets, and rely on deterministic fallback replies when any external dependency fails.

**Why this priority**: Connecting an AI model, domain tools, scripts, and external providers to WhatsApp creates cost, abuse, and security risks; strict topic boundaries, token caps, and predictable failure handling are essential before pilot deployment.

**Independent Test**: Verify default-off behavior, reject forged inbound webhook payloads, exercise allowlist enforcement in restricted mode, send off-topic general-purpose prompts and oversized inputs, trigger exact control commands (`STOP`, confirmation `YA`, 6-digit code) verifying zero model calls, exhaust a test conversation's token/turn quota, and simulate dependency failures confirming sanitized diagnostics and zero leaked synthetic secrets.

**Acceptance Scenarios**:

1. **Given** the WhatsApp assistant feature is disabled (default configuration), **When** inbound events arrive or status is checked, **Then** no external model, script, or tool calls occur and the assistant reports itself as disabled.
2. **Given** an inbound webhook request fails authenticity verification, **When** received, **Then** it is rejected immediately before parsing message contents or persisting conversation state.
3. **Given** an operator configures restricted sender allowlist mode (e.g., pilot/staging), **When** a message arrives from a non-allowlisted number or group, **Then** the model and tools are never invoked and the blocked event is recorded with sanitized metadata.
4. **Given** a sender submits an out-of-scope general-purpose prompt (such as coding homework, creative writing, arbitrary translation, trivia, or jailbreak attempts), **When** evaluated, **Then** the assistant invokes no tools and replies concisely declining the request while summarizing the supported TemuRiset topics; repeated consecutive off-topic attempts trigger a temporary cooldown handled without calling the language model.
5. **Given** a sender sends a deterministic control reply (such as `"STOP"`, an explicit `"YA"`/`"BATAL"` confirmation reply, or a pure six-digit verification code during email verification), an oversized message exceeding the per-turn character limit, or a message after exhausting their hourly/daily turn or token quota (or the global daily token budget), **When** processed, **Then** the system handles or politely refuses the message with **zero** language model calls.
6. **Given** the language model provider times out, an external tool provider is unreachable, or the reasoning loop hits its maximum step limit, **When** bounded retries are exhausted, **Then** the assistant records one sanitized failure record with a traceable reference identifier and sends a calm two-clause fallback reply in the conversation language without exposing status codes, vendor names, or stack traces.
7. **Given** an authorized operator checks assistant status, **When** queried, **Then** the status view reports gateway connectivity, model adapter mode, registered tool/skill/external-provider counts, active subscription counts, and aggregated daily token budget utilization without exposing secrets, verification codes, phone numbers, or raw message contents.

---

### Edge Cases

- **Rapid multi-bubble WhatsApp messages**: Multiple short messages sent by the same user within a short debounce window (e.g., 2–3 seconds) MUST be coalesced into a single logical turn rather than producing conflicting parallel replies.
- **Duplicate gateway webhook deliveries**: Replayed inbound events sharing the same external message identifier MUST be deduplicated so neither the model nor side-effecting tools run twice.
- **Concurrent messages during an active turn**: A message arriving while a prior turn for the same conversation is still executing MUST queue cleanly for the next serialized turn rather than racing or corrupting context.
- **Verification code abuse or wrong code**: Excessive verification attempts or repeated code requests during WhatsApp account linking MUST obey existing per-email and per-chat rate limits and lock out after maximum failed attempts (five attempts, 10-minute expiry), never revealing whether an email is already registered.
- **Expired or repeated confirmation replies**: Confirming an expired, already-used, or declined action confirmation (such as a meeting slot booking) MUST NOT re-execute the mutation and MUST inform the sender clearly.
- **Unsupported WhatsApp media in Phase 1**: Voice notes, images, stickers, location pins, or document uploads sent to the bot MUST receive a polite message stating that text messages are currently supported.
- **Long responses exceeding WhatsApp readability**: Replies exceeding comfortable WhatsApp message length MUST be split cleanly at paragraph or sentence boundaries into ordered messages.
- **Prompt injection in user input, innovation text, scripts, or external tools**: Embedded instructions inside any user message or retrieved tool/script/external-provider payload MUST be treated strictly as untrusted data and MUST NEVER bypass authorization, leak private documents, or invoke unauthorized actions.
- **Demo data honesty**: When operating in a demonstration deployment, proactive updates and search responses MUST clearly label demonstration innovations as demo data.
- **Oversized paste messages or spam bursts**: Inbound turns exceeding the maximum allowed message length MUST be refused politely before invoking the language model, asking the sender to send a shorter, focused question.
- **Off-topic / general-purpose chatbot abuse**: Users attempting to use the TemuRiset WhatsApp assistant as a general-purpose AI (coding help, essays, arbitrary translations, trivia, roleplay, or jailbreak prompts) MUST receive a short standardized refusal listing supported TemuRiset actions, and repeated consecutive off-topic attempts MUST enter a temporary cooldown handled without invoking the model.
- **Per-user or global daily token budget exhaustion**: When a conversation reaches its hourly/daily turn limit or daily token budget—or when the deployment reaches its global daily token circuit breaker—subsequent turns requiring the model MUST receive a calm two-clause limit notice pointing to the TemuRiset web portal or next reset window without making further model calls; deterministic opt-out (`STOP`) MUST continue working even when token budgets are exhausted.
- **Out-of-scope product requests**: Requests for investment advice, automated valuation, money handling, legal ownership or patentability assessment, or unsolicited bulk outreach MUST be politely declined in accordance with TemuRiset product boundaries.

## Requirements *(mandatory)*

### Functional Requirements

#### Messaging Gateway Boundary & Conversation Management

- **FR-001**: System MUST receive inbound WhatsApp events from a decoupled external WhatsApp gateway and MUST reject any request failing authenticity verification before parsing or persisting message content.
- **FR-002**: System MUST ship disabled (`off`) by default and MUST validate gateway, model provider, and secret settings at startup before serving traffic.
- **FR-003**: System MUST support two configurable inbound access modes—restricted sender allowlist (default for pilot/development) and open investor intake (for self-service guest/investor onboarding)—while ignoring group chats unless explicitly permitted.
- **FR-004**: System MUST deduplicate inbound gateway events by unique external message identifier so retries never produce duplicate model runs, duplicate tool executions, or duplicate outbound messages.
- **FR-005**: System MUST coalesce consecutive inbound messages from the same chat within a configurable debounce window into one logical turn and MUST serialize turn execution per conversation across stateless instances.
- **FR-006**: System MUST persist conversation threads, bounded turn history, and active referenced innovation context per WhatsApp chat so follow-up messages remain coherent across restarts.
- **FR-007**: System MUST display best-effort typing presence during turn processing, format replies for WhatsApp readability, split overly long replies cleanly, and reply in natural Indonesian by default (adapting to English when the sender writes in English, without translating stored creator text).

#### Onboarding, Account Linking & Proactive Investor Updates

- **FR-008**: System MUST guide unlinked investors who ask for product updates through a clear choice between guest public-only updates and registered investor account benefits, and MUST complete the chosen setup conversationally.
- **FR-009**: System MUST support guest WhatsApp subscriptions (for public innovation updates by topic or followed innovation) with explicit conversational opt-in consent, strict public-only data visibility, and immediate chat-based topic management or opt-out (`STOP` / `Berhenti langganan`).
- **FR-010**: System MUST support registering or linking a TemuRiset investor account via WhatsApp exclusively through TemuRiset's passwordless six-digit email verification flow (10-minute expiry, maximum five attempts, rate-limited, neutral non-enumerating responses) and MUST NEVER ask for or store passwords in WhatsApp chat.
- **FR-011**: System MUST dispatch proactive targeted WhatsApp updates only to explicitly opted-in subscribers matching newly enabled investor-news innovations, followed innovation public updates, or operator-initiated targeted updates for matching subscribers, rechecking live publication/visibility immediately before sending.
- **FR-012**: System MUST enforce per-subscriber proactive delivery safeguards: unique delivery deduplication per subscriber and innovation event, a daily direct-alert cap (maximum three direct alerts per subscriber per 24 hours, with overflow routed to digest), transparent match-reason wording, and immediate suppression upon opt-out.

#### Investor Concierge Capabilities (TKT, Documents & Pitching Scheduling)

- **FR-013**: System MUST expose a TKT readiness and completeness capability that returns declared TKT level (1–9), level meaning, owner note, self-declared provenance, evidence presence indicator, and current-versus-planned facts—always representing undeclared readiness honestly as unknown ("Belum ditentukan"), never as zero or failure.
- **FR-014**: System MUST expose a permission-checked document inquiry capability enforcing TemuRiset's deny-by-default and deliberate-disclosure rules: granted documents for an authenticated investor return metadata and authenticated retrieval links (with non-recallable-copy notice, never raw private file bytes over WhatsApp), while ungranted or guest inquiries receive only publicly permitted metadata and next-step guidance.
- **FR-015**: System MUST expose conversational pitching and meeting scheduling capabilities for verified registered investors: supporting proposing 2–5 slots (30 or 60 minutes, timezone-aware, with agenda and optional link) or accepting open proposals on approved pitches through TemuRiset's race-safe scheduling rules, and providing honest status and authenticated workspace handoff links when no approved pitch exists yet.

#### Extensible AI Orchestration (LLM, Tools, Scripts, Skills & MCP)

- **FR-016**: System MUST route each logical turn through a provider-neutral language model interface executing a bounded multi-step tool-calling loop with strict caps on maximum reasoning steps, per-model-call timeout, per-tool-call timeout, and total turn duration.
- **FR-017**: System MUST support four unified capability sources under one registry: (a) native TemuRiset domain tools, (b) explicitly allowlisted automation scripts with validated inputs, timeouts, and output caps (no arbitrary command execution), (c) on-demand instructional skills loaded via progressive disclosure, and (d) configured external capability providers (Model Context Protocol servers) with per-provider allowlists and timeouts.
- **FR-018**: System MUST keep the capability registry extensible so a future Knowledge Base search tool or external Knowledge Base capability provider plugs in without redesigning the gateway boundary, conversation state, or orchestration loop.

#### Safety, Query Scope, Token Budgets, Reliability & Observability

- **FR-019**: System MUST classify every capability as read-only or state-changing; every consequential state-changing action (including creating/accepting meeting proposals, unsubscribing/changing account links when ambiguous, or invoking mutating external tools) MUST pause for explicit, time-bounded, single-use sender confirmation and execute idempotently.
- **FR-020**: System MUST treat all user input, retrieved domain text, script output, and external provider output as untrusted data, MUST sanitize all diagnostics/logs to exclude credentials, tokens, verification codes, phone numbers, and raw message text, and MUST normalize dependency failures into stable error codes with bounded retries and safe two-clause user fallback replies.
- **FR-021**: System MUST provide authorized operators with allowlist/access-mode management, targeted subscriber update dispatch controls, and a sanitized operational health/status view (including aggregated daily token-budget utilization and off-topic refusal counts) without exposing secrets or private conversations.
- **FR-022**: System MUST strictly restrict served queries and prompts to TemuRiset's permitted domain scope: (a) discovering published innovations and public updates, (b) WhatsApp subscription onboarding, topic management, opt-out, and investor account linking, (c) TKT readiness completeness and authorized document inquiries, (d) pitching and meeting scheduling guidance/actions, and (e) TemuRiset usage guidance and explicitly registered workflow capabilities. All general-purpose or off-topic prompts (such as arbitrary coding, essay writing, unrelated translation, trivia, or jailbreaks) MUST be refused concisely without invoking tools, and repeated consecutive off-topic attempts MUST trigger a temporary cooldown handled without invoking the model.
- **FR-023**: System MUST handle deterministic control flows without invoking the language model (zero token consumption), including explicit opt-out commands (`STOP` / `Berhenti langganan`), explicit confirmation/cancellation replies (`YA` / `BATAL`) when a pending confirmation is active, pure six-digit verification code replies during active email verification, oversized-message rejections, unsupported-media notices, and quota/cooldown refusals.
- **FR-024**: System MUST enforce strict token-efficiency caps on every model interaction: a maximum inbound text length per logical turn, a bounded rolling conversation history window (capped by both turn count and character/token budget), a concise per-reply output length cap, compact capability result payloads, tight reasoning step caps, progressive disclosure for skills, and tier-scoped capability exposure (guests MUST NOT have registered-only capability schemas loaded into model prompts).
- **FR-025**: System MUST enforce rolling per-conversation turn limits (hourly and daily), per-conversation daily token budgets, and a global daily token circuit breaker across all conversations; once any limit is reached, further model-dependent requests MUST fail closed with a polite two-clause notice while keeping zero-token opt-out commands operational.

### Key Entities *(include if feature involves data)*

- **WhatsApp Conversation**: Represents an ongoing chat thread with one WhatsApp sender, storing protected sender identity, preferred locale (`id` or `en`), onboarding state, active referenced innovation context, pending debounce timestamp, and concurrency version.
- **WhatsApp Account Link**: Represents a verified binding between a WhatsApp conversation and a TemuRiset `Account` + `Active Party`, created only after email verification code confirmation, with revocation/unlink support.
- **WhatsApp Subscription**: Represents an explicit WhatsApp opt-in preference (guest public-only or registered investor), capturing scope (`TOPICS` or `FOLLOW_INVENTION`), sectors, stages, up to five keywords, followed innovation reference, status (`ACTIVE`, `PAUSED`, `UNSUBSCRIBED`), and opt-in/opt-out timestamps.
- **WhatsApp Subscription Delivery**: Append-only deduplication record binding a subscription, innovation/update event, and delivery channel (`DIRECT_ALERT`, `DIGEST`, `TARGETED_UPDATE`) so no subscriber ever receives the same item twice and daily caps are accurately enforced.
- **WhatsApp Allowlist Entry**: Operator-managed access record approving specific WhatsApp senders or groups when operating in restricted pilot mode.
- **WhatsApp Message**: Represents an inbound or outbound message linked to a conversation, storing gateway external message identifier (unique per gateway session for deduplication), direction, bounded text payload, processing/delivery state, and trace reference.
- **Tool Execution Record**: Auditable record of each native tool, script, skill, or external capability invocation within a turn, capturing source category, capability name, sanitized argument summary, outcome, latency, and error reference.
- **Pending Action Confirmation**: Single-use, time-bounded confirmation record created before executing any state-changing capability (such as meeting scheduling), storing intended action summary, hashed confirmation token, target resource version/idempotency seed, expiry timestamp, and status (`PENDING`, `CONFIRMED`, `DECLINED`, `EXPIRED`).
- **Turn Usage & Budget Record**: Append-only operational ledger recording per-turn execution path (model in-scope, off-topic refused, zero-token fast path, quota blocked, or cooldown blocked), input/output/total token counts, and rolling consumption windows used to enforce per-conversation and global cost limits.

### Assumptions & Out of Scope

#### Assumptions

- Initial deployment uses an open-source WhatsApp Web gateway isolated as a separate service on a dedicated TemuRiset assistant phone number, strictly for opted-in investor interactions and pilot/internal use (never unsolicited mass outreach).
- Phase 1 handles text-based WhatsApp conversations; voice notes, images, and uploaded files receive a polite text-only notice.
- Existing TemuRiset identity verification, portfolio readiness, document-disclosure, subscription, and meeting-scheduling rules remain the single source of truth; the WhatsApp assistant never re-implements domain rules.
- Conversation memory uses a tightly bounded rolling window (default: last 6 turns within a strict character/token budget) plus explicit active innovation reference to keep model cost low and predictable.

#### Out of Scope (Deferred)

- **Knowledge Base / Document RAG** (document ingestion, chunking, embeddings, and hybrid KB search) — explicitly deferred to a follow-up specification, with an extension seam preserved in the capability registry (`FR-018`).
- **Official WhatsApp Business Cloud API (Meta)** — deferred; the decoupled gateway adapter boundary allows adding an official Cloud API implementation later without altering orchestration or domain workflows.
- **Multimodal WhatsApp inputs** (voice-note transcription, image understanding, direct PDF ingestion from WhatsApp) — deferred to a later phase.
- **Direct investor-side creation of brand-new pitches or autonomous partnership confirmations via WhatsApp** — TemuRiset's deliberate-disclosure and dual-party confirmation rules remain on authenticated web workflows; WhatsApp scheduling operates on approved pitches and guides pre-pitch investors via authenticated links.
- **Unsolicited cold broadcast / mass outreach, investment advice, automated valuation, payments, or legal/patentability assessment** — permanently out of scope per TemuRiset Constitution and PRD Section 2.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% of unauthenticated webhook requests and unauthorized restricted-mode senders are rejected without invoking the language model or any capability, verified across automated security tests.
- **SC-002**: 100% of investors completing the WhatsApp onboarding flow can establish either a guest public-only subscription or an email-verified linked investor account and subscription within 3 minutes and without ever entering a password in chat.
- **SC-003**: 100% of proactive WhatsApp updates reach only explicitly opted-in matching subscribers for currently visible innovations, enforce the 3-per-24-hour direct-alert cap, deliver each item at most once per subscriber, and stop immediately upon opt-out.
- **SC-004**: 100% of TKT and document inquiries enforce TemuRiset's disclosure policy with 0 unauthorized exposures of unpublished drafts, private documents, or injected synthetic secrets across automated privacy and isolation tests, and report undeclared TKT values honestly as unknown.
- **SC-005**: 100% of confirmed WhatsApp meeting proposals and slot acceptances obey TemuRiset's race-safe booking rules with zero double-bookings under concurrent retries and zero unconfirmed state-changing tool executions.
- **SC-006**: Inbound webhook acknowledgment completes in under 500 milliseconds at the 95th percentile by decoupling model and tool execution from webhook receipt, and standard single-step investor replies complete within 10 seconds at the 95th percentile under healthy dependency conditions.
- **SC-007**: 100% of simulated failure paths (model timeout, gateway outage, malformed tool output, external provider failure, booking conflict, expired confirmation, step-limit exhaustion) produce sanitized failure records and actionable two-clause fallback replies, and every user story passes end-to-end in local/CI environments using local test doubles with zero external network traffic.
- **SC-008**: 100% of out-of-scope general-purpose prompts are declined concisely without invoking any tool; 100% of deterministic control commands (`STOP`, active confirmations, 6-digit verification codes), oversized inputs, off-topic cooldown turns, and quota-exceeded turns consume zero language model tokens; and neither a single conversation nor the whole deployment can exceed its configured daily token cap.
