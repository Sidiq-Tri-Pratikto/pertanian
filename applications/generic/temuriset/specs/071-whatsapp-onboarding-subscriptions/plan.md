# Implementation plan · 071 WhatsApp investor onboarding, account linking & proactive alerts

**Scope**: [spec.md](spec.md) · [Announcements API contract](contracts/announcements-api.yaml) · [Milestone ADRs](../069-whatsapp-gateway-foundation/research.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Summary

Add the three onboarding/subscription tables via expand-only migration `0037`, register Flow 1 conversational tools in `ToolRegistry` (plus wire Slice `070`'s zero-LLM fast-path hooks for `STOP` and 6-digit OTP), implement the proactive investor update pipeline (`AlertService` consuming outbox events + weekly digest + paced targeted announcements), and expose operator-guarded `POST /api/v1/whatsapp/announcements` plus `active_subscriptions` counts on `GET /api/v1/whatsapp/status`.

## Migration (`0037_whatsapp_onboarding_subscriptions.py`)

Strictly **expand-only** (`down_revision = "0036"`, zero mutations to existing tables):

1. **`whatsapp_account_links`**: `id` (UUID PK), `conversation_id` (FK `whatsapp_conversations.id` `ON DELETE CASCADE`), `account_id` (FK `accounts.id` `ON DELETE CASCADE`), `active_party_id` (FK `parties.id` `ON DELETE RESTRICT`), `status` (`PENDING_VERIFICATION | ACTIVE | REVOKED`), `pending_email_hmac` (`CHAR(64)` NULL), `pending_display_name` (`VARCHAR(160)` NULL), `pending_expires_at` (`TIMESTAMPTZ` NULL), `verified_at`, `revoked_at`, `version`, `created_at`, `updated_at`.
   - Partial unique index `uq_wa_account_links_active_conv` on `(conversation_id) WHERE status = 'ACTIVE'`.
   - Partial index `ix_wa_account_links_account` on `(account_id) WHERE status = 'ACTIVE'`.
2. **`whatsapp_subscriptions`**: `id`, `conversation_id` (FK `ON DELETE CASCADE`), `tier` (`GUEST_PUBLIC | REGISTERED_INVESTOR`), `scope` (`TOPICS | FOLLOW_INVENTION`), `invention_id` (UUID NULL FK `inventions.id` `ON DELETE CASCADE`), `sectors` (`TEXT[]`), `stages` (`TEXT[]`), `keywords` (`TEXT[]`, ≤ 5), `status` (`ACTIVE | PAUSED | UNSUBSCRIBED`), `opted_in_at`, `unsubscribed_at`, `version`, `created_at`, `updated_at`.
   - Check `ck_wa_subscriptions_scope_invention` enforcing `invention_id` presence iff `scope = 'FOLLOW_INVENTION'`.
   - Partial unique indexes on active `TOPICS` per conversation and active `FOLLOW_INVENTION` per `(conversation_id, invention_id)`.
3. **`whatsapp_subscription_deliveries`**: `id`, `subscription_id` (FK `ON DELETE CASCADE`), `conversation_id` (FK `ON DELETE CASCADE`), `invention_id` (FK `ON DELETE CASCADE`), `event_key` (`VARCHAR(128)`), `channel_kind` (`DIRECT_ALERT | WEEKLY_DIGEST | TARGETED_ANNOUNCEMENT`), `match_reason` (`TEXT`), `status` (`QUEUED | SENT | SUPPRESSED | FAILED`), `created_at`, `sent_at`.
   - Unique index `uq_wa_deliveries_dedup` on `(subscription_id, invention_id, event_key)`.
   - Index `ix_wa_deliveries_daily_cap` on `(conversation_id, channel_kind, created_at)`.

## Domain Tools (Flow 1 — `app/whatsapp/service/onboarding_tools.py`)

| Tool Name | Auth Level | Side Effect | Input | Domain Authority |
|---|---|---|---|---|
| `subscribe_whatsapp_public` | `PUBLIC` | `READ_ONLY` *(user opt-in)* | `{scope: "TOPICS" \| "FOLLOW_INVENTION", sectors?, stages?, keywords? (<=5), invention_id?}` | Creates/updates active `whatsapp_subscriptions` (`GUEST_PUBLIC` or `REGISTERED_INVESTOR`), verifying public/digest visibility. |
| `manage_whatsapp_subscription` | `PUBLIC` | `READ_ONLY` *(self-service)* | `{action: "LIST" \| "UPDATE_TOPICS" \| "UNSUBSCRIBE_ALL" \| "UNFOLLOW", subscription_id?, sectors?, stages?, keywords?}` | Lists, updates, or immediately deactivates WhatsApp subscriptions. |
| `start_whatsapp_account_link` | `PUBLIC` | `READ_ONLY` | `{display_name, email, time_zone?}` | Calls `IdentityService` 6-digit OTP flow (10-min TTL, rate-limited, neutral response), sets `onboarding_state = 'AWAITING_EMAIL_CODE'`. |
| `complete_whatsapp_account_link` | `PUBLIC` | `READ_ONLY` | `{email, code (6 digits)}` | Verifies via `IdentityService` (max 5 attempts), creates/links personal `mitra` account, activates `whatsapp_account_links`, upgrades active subscriptions to `REGISTERED_INVESTOR`. |

## Proactive Alerts & Worker Jobs (`app/whatsapp/service/alert_service.py`)

- **Outbox consumer `whatsapp.investor_alerts`**: listens to `invention.published`, `invention.digest_enabled`, and `invention.update_published`; matches active `whatsapp_subscriptions`, inserts dedup rows in `whatsapp_subscription_deliveries`, checks 3/24h direct-alert cap, rechecks live visibility/opt-out right before sending, updates `conversation.active_invention_id`, and paces gateway calls (`1.5 s` default).
- **Scheduled job `whatsapp.weekly_digest`**: self-renewing Monday `09:00 Asia/Jakarta` job summarizing overflow/queued matches.
- **Job `whatsapp.targeted_broadcast`**: enqueued by `POST /api/v1/whatsapp/announcements` (operator-only, `Idempotency-Key` required, rejects non-eligible/non-digest innovations with `409`), targets only matching opted-in subscribers.
- **Privacy deletion hook**: subscribes to account erasure events (Spec `034`) to revoke `whatsapp_account_links` and redact encrypted payloads.

## Target file additions

```text
applications/generic/temuriset/applications/temuriset-api/
├── migrations/versions/0037_whatsapp_onboarding_subscriptions.py
├── app/whatsapp/
│   ├── router.py                           # Add POST /api/v1/whatsapp/announcements
│   ├── service/
│   │   ├── onboarding_tools.py             # Flow 1 tools + zero-LLM STOP & 6-digit OTP hooks
│   │   ├── alert_service.py                # Outbox alerts, weekly digest, targeted announcements
│   │   └── operator_service.py             # Add active_subscriptions counts to GET /status
│   └── repository/...                      # Persistence for links, subscriptions & deliveries
└── tests/
    ├── unit/whatsapp/{test_onboarding_and_linking.py,test_proactive_alerts_and_caps.py}
    └── integration/{test_isolation.py,whatsapp/test_onboarding_and_alerts.py}
```

## Delivery sequence

1. Ship expand-only migration `0037_whatsapp_onboarding_subscriptions.py`, ORM models, and repository methods.
2. Implement Flow 1 onboarding/subscription tools and wire zero-LLM `STOP` + 6-digit OTP fast paths into `ScopeGuardService`.
3. Implement `AlertService` (`whatsapp.investor_alerts`, `whatsapp.weekly_digest`, `whatsapp.targeted_broadcast`) and privacy deletion cleanup.
4. Add `POST /api/v1/whatsapp/announcements`, register it in `tests/integration/test_isolation.py`, add `active_subscriptions` to `GET /status`, regenerate `contracts/openapi.json`, and run tests.

## Verification & evidence

- Unit & integration tests proving guest vs. registered onboarding via real `IdentityService` + `mailbox_messages` (zero passwords, neutral non-enumerating email prompts, 5-attempt lockout), zero-LLM `STOP`, 3/24h cap, unique delivery dedup, live visibility rechecks, demo labelling, and operator isolation on `/announcements`.
- Standard gates: `make check`, `make openapi && git diff --exit-code ../../contracts/openapi.json`, `alembic check`, `migration_compat.sh`.
