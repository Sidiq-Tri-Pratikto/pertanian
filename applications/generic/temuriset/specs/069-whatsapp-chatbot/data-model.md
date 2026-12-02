# Data Model: WhatsApp AI Assistant (`069-whatsapp-chatbot`)

**Branch**: `069-whatsapp-chatbot` | **Date**: 2026-12-02 | **Spec**: [spec.md](spec.md)

## Migration Strategy

- **Migration file**: Next sequential expand-only Alembic migration (against current `main` head `0032_public_page_funding_scope.py`, this is `0033_whatsapp_chatbot.py`).
- **Backward compatibility (`temuriset-migration-compat.yml`)**: Strictly **expand-only**—creates new `whatsapp_*` tables only; adds **zero** columns, constraints, or mutations to any existing TemuRiset table. Previous API/worker code continues running cleanly against the upgraded database.
- **Standard conventions (`architecture.md`)**: Every table uses UUID `id` primary keys, UTC `timestamptz` (`created_at`, and `updated_at` + `version INT NOT NULL DEFAULT 1` on mutable tables), and no plaintext phone numbers/tokens in unencrypted columns or logs.

## Encryption & Lookup Strategy for Sender Identifiers

WhatsApp sender identifiers (`chat_jid`, e.g., `62812...@c.us` or `62812...@s.whatsapp.net`) are treated as personal data:

- `chat_jid_hmac` (`CHAR(64)`): Keyed HMAC-SHA256 digest of the canonical normalized JID using a derived subkey from `WHATSAPP_ENVELOPE_KEY` (allows exact indexed lookups and uniqueness constraints without exposing plaintext phone numbers in indexes, audit logs, or diagnostics).
- `chat_jid_encrypted` (`TEXT`): Fernet-encrypted canonical JID using `app/core/secret_envelope.py` (decrypted only in memory at the moment an outbound reply or proactive update is sent to the WhatsApp gateway).

---

## Tables

### 1. `whatsapp_conversations`

Represents one WhatsApp chat thread and its conversational state.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `gateway_session` | `VARCHAR(64)` | NOT NULL (e.g., `"default"`) |
| `chat_jid_hmac` | `CHAR(64)` | NOT NULL; unique (`gateway_session`, `chat_jid_hmac`) |
| `chat_jid_encrypted` | `TEXT` | NOT NULL; Fernet envelope |
| `chat_kind` | `VARCHAR(16)` | NOT NULL; `DIRECT` \| `GROUP` |
| `locale` | `VARCHAR(8)` | NOT NULL DEFAULT `'id'`; `id` \| `en` |
| `onboarding_state` | `VARCHAR(32)` | NOT NULL DEFAULT `'NEW'`; `NEW` \| `AWAITING_ACCOUNT_CHOICE` \| `AWAITING_EMAIL_CODE` \| `GUEST_ACTIVE` \| `LINKED_ACTIVE` |
| `active_invention_id` | `UUID` | NULL; FK → `inventions.id` (`ON DELETE SET NULL`), tracks most recently discussed or alerted innovation for seamless follow-up |
| `pending_debounce_until` | `TIMESTAMPTZ` | NULL; scheduled turn execution instant for burst coalescing |
| `consecutive_off_topic_count` | `INTEGER` | NOT NULL DEFAULT `0`; reset to `0` on any in-scope turn |
| `off_topic_cooldown_until` | `TIMESTAMPTZ` | NULL; when `> clock.now()`, turns are politely declined without calling the LLM |
| `last_message_at` | `TIMESTAMPTZ` | NULL |
| `status` | `VARCHAR(16)` | NOT NULL DEFAULT `'ACTIVE'`; `ACTIVE` \| `PAUSED` \| `BLOCKED` |
| `version` | `INTEGER` | NOT NULL DEFAULT `1` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

**Indexes**:
- `uq_wa_conversations_session_jid` UNIQUE (`gateway_session`, `chat_jid_hmac`)
- `ix_wa_conversations_active_invention` (`active_invention_id`) WHERE `active_invention_id IS NOT NULL`

**State transitions (`onboarding_state`)**:
- `NEW` → `AWAITING_ACCOUNT_CHOICE` (investor asks to subscribe; assistant asks guest vs register)
- `AWAITING_ACCOUNT_CHOICE` → `GUEST_ACTIVE` (investor opts into guest public updates)
- `AWAITING_ACCOUNT_CHOICE` / `GUEST_ACTIVE` / `NEW` → `AWAITING_EMAIL_CODE` (investor supplies display name + email for verification code)
- `AWAITING_EMAIL_CODE` → `LINKED_ACTIVE` (six-digit email code verified and account link created)
- `LINKED_ACTIVE` → `GUEST_ACTIVE` or `NEW` (explicit account unlink)

---

### 2. `whatsapp_account_links`

Verified binding between a WhatsApp conversation and a TemuRiset account and active acting party.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `account_id` | `UUID` | NOT NULL; FK → `accounts.id` (`ON DELETE CASCADE`) |
| `active_party_id` | `UUID` | NOT NULL; FK → `parties.id` (`ON DELETE RESTRICT`) |
| `status` | `VARCHAR(16)` | NOT NULL; `PENDING_VERIFICATION` \| `ACTIVE` \| `REVOKED` |
| `pending_email_hmac` | `CHAR(64)` | NULL; HMAC of normalized target email while `PENDING_VERIFICATION` |
| `pending_display_name` | `VARCHAR(160)` | NULL; cleared once verified or expired |
| `pending_expires_at` | `TIMESTAMPTZ` | NULL; 10-minute verification window (matches Spec 006) |
| `verified_at` | `TIMESTAMPTZ` | NULL |
| `revoked_at` | `TIMESTAMPTZ` | NULL |
| `version` | `INTEGER` | NOT NULL DEFAULT `1` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

**Indexes**:
- `uq_wa_account_links_active_conv` UNIQUE (`conversation_id`) WHERE `status = 'ACTIVE'` (at most one active TemuRiset account linked per WhatsApp chat)
- `ix_wa_account_links_account` (`account_id`) WHERE `status = 'ACTIVE'`

**Validation rules**:
- An `ACTIVE` link is written **only** after `IdentityService` confirms a valid six-digit email code.
- Every registered-investor tool re-validates live account status and membership capabilities for `(account_id, active_party_id)` through `app/access/service/policy.py`.

---

### 3. `whatsapp_subscriptions`

Explicit opt-in WhatsApp update preferences for both guests (public-only) and registered investors.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `tier` | `VARCHAR(16)` | NOT NULL; `GUEST_PUBLIC` \| `REGISTERED_INVESTOR` |
| `scope` | `VARCHAR(24)` | NOT NULL; `TOPICS` \| `FOLLOW_INVENTION` |
| `invention_id` | `UUID` | NULL; FK → `inventions.id` (`ON DELETE CASCADE`); required when `scope = 'FOLLOW_INVENTION'`, NULL when `scope = 'TOPICS'` |
| `sectors` | `TEXT[]` | NOT NULL DEFAULT `'{}'` |
| `stages` | `TEXT[]` | NOT NULL DEFAULT `'{}'` |
| `keywords` | `TEXT[]` | NOT NULL DEFAULT `'{}'` (validated ≤ 5 keywords, matching Spec 046) |
| `status` | `VARCHAR(16)` | NOT NULL DEFAULT `'ACTIVE'`; `ACTIVE` \| `PAUSED` \| `UNSUBSCRIBED` |
| `opted_in_at` | `TIMESTAMPTZ` | NOT NULL |
| `unsubscribed_at` | `TIMESTAMPTZ` | NULL |
| `version` | `INTEGER` | NOT NULL DEFAULT `1` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

**Constraints & Indexes**:
- `ck_wa_subscriptions_scope_invention` CHECK (`(scope = 'FOLLOW_INVENTION' AND invention_id IS NOT NULL) OR (scope = 'TOPICS' AND invention_id IS NULL)`)
- `uq_wa_subscriptions_active_topics` UNIQUE (`conversation_id`) WHERE `scope = 'TOPICS' AND status = 'ACTIVE'`
- `uq_wa_subscriptions_active_follow` UNIQUE (`conversation_id`, `invention_id`) WHERE `scope = 'FOLLOW_INVENTION' AND status = 'ACTIVE'`
- `ix_wa_subscriptions_active_lookup` (`status`, `scope`, `invention_id`)

---

### 4. `whatsapp_subscription_deliveries`

Append-only deduplication and rate-cap ledger for proactive WhatsApp updates.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `subscription_id` | `UUID` | NOT NULL; FK → `whatsapp_subscriptions.id` (`ON DELETE CASCADE`) |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `invention_id` | `UUID` | NOT NULL; FK → `inventions.id` (`ON DELETE CASCADE`) |
| `event_key` | `VARCHAR(128)` | NOT NULL (e.g., `invention.published:<inv_id>`, `update:<update_id>`, `announcement:<op_id>`) |
| `channel_kind` | `VARCHAR(24)` | NOT NULL; `DIRECT_ALERT` \| `WEEKLY_DIGEST` \| `TARGETED_ANNOUNCEMENT` |
| `match_reason` | `TEXT` | NOT NULL (recorded transparent reason, e.g., sector/stage/follow match) |
| `status` | `VARCHAR(16)` | NOT NULL; `QUEUED` \| `SENT` \| `SUPPRESSED` \| `FAILED` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `sent_at` | `TIMESTAMPTZ` | NULL |

**Constraints & Indexes**:
- `uq_wa_deliveries_dedup` UNIQUE (`subscription_id`, `invention_id`, `event_key`) — guarantees no subscriber receives the same innovation/update twice even under worker retries.
- `ix_wa_deliveries_daily_cap` (`conversation_id`, `channel_kind`, `created_at`) — fast check of the 3-per-24-hour direct alert cap per subscriber.

---

### 5. `whatsapp_allowlist_entries`

Operator-managed allowlist enforced when `WHATSAPP_ACCESS_MODE=allowlist` (default for pilot/development).

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `gateway_session` | `VARCHAR(64)` | NOT NULL DEFAULT `'default'` |
| `chat_jid_hmac` | `CHAR(64)` | NOT NULL; unique (`gateway_session`, `chat_jid_hmac`) |
| `chat_jid_masked` | `VARCHAR(32)` | NOT NULL (e.g., `+62***8901`, safe for operator UI/list) |
| `chat_kind` | `VARCHAR(16)` | NOT NULL DEFAULT `'DIRECT'`; `DIRECT` \| `GROUP` |
| `label` | `VARCHAR(120)` | NOT NULL (operator label, e.g., `"Pilot Investor A"`) |
| `enabled` | `BOOLEAN` | NOT NULL DEFAULT `true` |
| `created_by_account_id` | `UUID` | NOT NULL; FK → `accounts.id` |
| `version` | `INTEGER` | NOT NULL DEFAULT `1` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

---

### 6. `whatsapp_messages`

Inbound and outbound conversation messages with idempotent deduplication and bounded retention.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `gateway_session` | `VARCHAR(64)` | NOT NULL |
| `external_message_id` | `VARCHAR(160)` | NULL on unsent outbound, NOT NULL on inbound; unique (`gateway_session`, `external_message_id`) WHERE `external_message_id IS NOT NULL` |
| `direction` | `VARCHAR(16)` | NOT NULL; `INBOUND` \| `OUTBOUND` |
| `message_type` | `VARCHAR(24)` | NOT NULL DEFAULT `'TEXT'`; `TEXT` \| `UNSUPPORTED_MEDIA` |
| `body_encrypted` | `TEXT` | NOT NULL; Fernet-encrypted bounded UTF-8 text (max 4,096 chars inbound; never logged) |
| `processing_status` | `VARCHAR(24)` | NOT NULL; `RECEIVED` \| `COALESCED` \| `PROCESSING` \| `PROCESSED` \| `SENT` \| `FAILED` |
| `turn_id` | `UUID` | NULL; groups coalesced inbound bubbles and their generated outbound reply(ies) |
| `referenced_invention_id` | `UUID` | NULL; tracks innovation referenced by proactive alert or reply |
| `error_code` | `VARCHAR(64)` | NULL; internal `APP-*` code on failure |
| `reference_id` | `VARCHAR(64)` | NULL; error recorder reference ID on failure |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |

**Indexes**:
- `uq_wa_messages_external_id` UNIQUE (`gateway_session`, `external_message_id`) WHERE `external_message_id IS NOT NULL`
- `ix_wa_messages_conv_created` (`conversation_id`, `created_at` DESC) — loads bounded rolling history window efficiently.
- `ix_wa_messages_pending_inbound` (`conversation_id`, `processing_status`) WHERE `direction = 'INBOUND' AND processing_status = 'RECEIVED'`

---

### 7. `whatsapp_tool_executions`

Append-only audit and telemetry trail for every tool, script, skill, or MCP call executed inside an agent turn.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `turn_id` | `UUID` | NOT NULL |
| `step_index` | `INTEGER` | NOT NULL (`>= 1`) |
| `tool_source` | `VARCHAR(16)` | NOT NULL; `DOMAIN` \| `SCRIPT` \| `SKILL` \| `MCP` |
| `tool_name` | `VARCHAR(128)` | NOT NULL (e.g., `get_innovation_tkt_readiness`, `mcp__calendar__check`) |
| `side_effect` | `VARCHAR(16)` | NOT NULL; `READ_ONLY` \| `MUTATING` |
| `sanitized_args` | `JSONB` | NOT NULL DEFAULT `'{}'`; passed through `app/core/errors/sanitize.py` before insert |
| `outcome` | `VARCHAR(24)` | NOT NULL; `SUCCEEDED` \| `FAILED` \| `DENIED` \| `TIMED_OUT` \| `AWAITING_CONFIRMATION` |
| `duration_ms` | `INTEGER` | NOT NULL (`>= 0`) |
| `error_code` | `VARCHAR(64)` | NULL |
| `reference_id` | `VARCHAR(64)` | NULL |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |

---

### 8. `whatsapp_pending_confirmations`

Time-bounded, single-use confirmation gate for every state-changing capability (such as pitching meeting slot proposals/acceptances or mutating external MCP tools).

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `turn_id` | `UUID` | NOT NULL |
| `tool_source` | `VARCHAR(16)` | NOT NULL; `DOMAIN` \| `SCRIPT` \| `MCP` |
| `tool_name` | `VARCHAR(128)` | NOT NULL |
| `arguments_encrypted` | `TEXT` | NOT NULL; Fernet-encrypted canonical JSON arguments |
| `summary_text` | `TEXT` | NOT NULL; human-readable Indonesian/English confirmation summary shown to user |
| `idempotency_key` | `VARCHAR(128)` | NOT NULL; deterministic key passed into downstream TemuRiset mutation (`SchedulingService`, etc.) |
| `expected_version` | `INTEGER` | NULL; pinned aggregate version when mutating a versioned resource |
| `status` | `VARCHAR(16)` | NOT NULL DEFAULT `'PENDING'`; `PENDING` \| `CONFIRMED` \| `DECLINED` \| `EXPIRED` \| `SUPERSEDED` |
| `expires_at` | `TIMESTAMPTZ` | NOT NULL (default: `created_at + 5 minutes`) |
| `decided_at` | `TIMESTAMPTZ` | NULL |
| `version` | `INTEGER` | NOT NULL DEFAULT `1` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL |

**Constraints & Indexes**:
- `uq_wa_confirmations_active_conv` UNIQUE (`conversation_id`) WHERE `status = 'PENDING'` — at most one active pending confirmation per conversation (creating a new one marks any older pending one `SUPERSEDED`).

**State transitions**:
- `PENDING` → `CONFIRMED` (explicit affirmative reply before `expires_at`; row locked `FOR UPDATE`, executes downstream tool idempotently, never re-executes on duplicate confirmation)
- `PENDING` → `DECLINED` (explicit negative reply such as `"TIDAK"` / `"BATAL"` / `"NO"`)
- `PENDING` → `EXPIRED` (evaluated lazily on read/reply whenever `clock.now() >= expires_at`)
- `PENDING` → `SUPERSEDED` (superseded by a newer confirmation request in the same conversation)

---

### 9. `whatsapp_turn_usage`

Append-only operational ledger tracking per-turn execution path, LLM token spend, and rolling quota consumption across stateless workers.

| Column | Type | Constraints / Notes |
|---|---|---|
| `id` | `UUID` | PK |
| `conversation_id` | `UUID` | NOT NULL; FK → `whatsapp_conversations.id` (`ON DELETE CASCADE`) |
| `turn_id` | `UUID` | NOT NULL |
| `execution_path` | `VARCHAR(32)` | NOT NULL; `LLM_IN_SCOPE` \| `LLM_OFF_TOPIC_REFUSED` \| `FAST_PATH_ZERO_TOKEN` \| `BLOCKED_QUOTA` \| `BLOCKED_INPUT_TOO_LARGE` \| `BLOCKED_OFF_TOPIC_COOLDOWN` |
| `model_id` | `VARCHAR(64)` | NULL when `llm_calls = 0` |
| `llm_calls` | `INTEGER` | NOT NULL DEFAULT `0` (`>= 0`) |
| `prompt_tokens` | `INTEGER` | NOT NULL DEFAULT `0` (`>= 0`) |
| `completion_tokens` | `INTEGER` | NOT NULL DEFAULT `0` (`>= 0`) |
| `total_tokens` | `INTEGER` | NOT NULL DEFAULT `0` (`>= 0`) |
| `created_at` | `TIMESTAMPTZ` | NOT NULL |

**Indexes**:
- `ix_wa_turn_usage_conv_created` (`conversation_id`, `created_at` DESC) — fast rolling hourly/daily per-conversation turn count and token sum.
- `ix_wa_turn_usage_global_day` (`created_at` DESC) INCLUDE (`total_tokens`, `execution_path`) — fast global daily token budget and operator status aggregation.

---

## Retention & Privacy Notes

- `whatsapp_messages.body_encrypted` and `whatsapp_pending_confirmations.arguments_encrypted` are pruned/redacted by a scheduled retention job (configurable `WHATSAPP_MESSAGE_RETENTION_DAYS`, default 30 days) and erased when a linked TemuRiset account completes a privacy deletion request (Spec 034 integration via outbox event).
- No plaintext message body, email address, verification code, phone number, or third-party credential is ever written to `audit_events`, `whatsapp_tool_executions.sanitized_args`, or centralized error logs.
