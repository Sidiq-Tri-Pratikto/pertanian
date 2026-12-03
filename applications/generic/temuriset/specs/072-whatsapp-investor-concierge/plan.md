# Implementation plan · 072 WhatsApp investor concierge (TKT, documents & pitching scheduling)

**Scope**: [spec.md](spec.md) · [Milestone ADRs](../069-whatsapp-gateway-foundation/research.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Summary

Implement the seven Flow 2 native TemuRiset domain tools inside `applications/temuriset-api/app/whatsapp/service/concierge_tools.py` and register them in `ToolRegistry` (built in `070`) with strict auth-tier tagging (`PUBLIC` vs `REGISTERED_INVESTOR`) and confirmation gating (`MUTATING` on scheduling writes). **Zero database migration** is needed—this slice reuses tables from `0035`–`0037` and existing TemuRiset domain services directly in-process.

## Domain Tool Contracts (`app/whatsapp/service/concierge_tools.py`)

| Tool Name | Auth Level | Side Effect | Input Parameters | Domain Authority & Disclosure Rules |
|---|---|---|---|---|
| `search_public_innovations` | `PUBLIC` | `READ_ONLY` | `{query?, sector?, stage?, min_tkt? (1..9), limit? (1..5)}` | `DiscoveryService` public projection (`public_view` only). Updates `active_invention_id` on single exact selection. Labels demo items when `DEMO_MODE=true`. |
| `get_innovation_details` | `PUBLIC` | `READ_ONLY` | `{invention_id?}` *(defaults to `active_invention_id`)* | `PortfolioService` public summary, sector, stage, exact public funding strings (currency/subject/basis/period), public innovator profile URL (`/profiles/{partyId}`), and latest 3 published updates. |
| `get_innovation_tkt_readiness` | `PUBLIC` *(richer facts if `REGISTERED_INVESTOR`)* | `READ_ONLY` | `{invention_id?}` | Reads `invention_readiness` (Spec `055`) + published `invention_facts`. Returns `tkt_level` (`1`–`9` or `null` → `"Belum ditentukan"`), meaning & group, owner note, `provenance: "SELF_DECLARED"`, `has_evidence` boolean, and current vs. planned facts. |
| `get_innovation_documents` | `REGISTERED_INVESTOR` *(guests receive safe upgrade guidance)* | `READ_ONLY` | `{invention_id?}` | Re-resolves live `Principal` via `whatsapp_account_links` + `app/access/service/policy.py` + `DocumentService`. Returns granted document titles, versions, review states, authenticated web links, and non-recallable-copy notice. If ungranted or revoked, returns only public `has_evidence` and pitching guidance—never private filenames or file bytes. |
| `get_pitch_schedule_context` | `REGISTERED_INVESTOR` | `READ_ONLY` | `{invention_id?}` | Reads investor party's pitches via `PitchService` & `SchedulingService`: pitch status, `next_action` (`app/discussion/service/next_action.py`), open `schedule_proposals` formatted in investor timezone, and confirmed `meetings`. When no approved pitch exists, returns authenticated innovation/workspace deep link. |
| `propose_meeting_slots` | `REGISTERED_INVESTOR` | `MUTATING` *(confirmation gate)* | `{pitch_id, slots_iso (2..5), minutes (30\|60), time_zone, agenda, link?, replaces_meeting_id?}` | Requires approved pitch + `schedule` capability. Pauses via `whatsapp_pending_confirmations`; on explicit `"YA"`, calls `SchedulingService.create_proposal` with deterministic `Idempotency-Key` and `expected_version`. |
| `accept_meeting_slot` | `REGISTERED_INVESTOR` | `MUTATING` *(confirmation gate)* | `{pitch_id, proposal_id, slot_id, expected_version}` | Requires approved pitch + `schedule` capability (cannot accept own proposal). Pauses via `whatsapp_pending_confirmations`; on `"YA"`, executes race-safe `SchedulingService.accept_slot`, returning recoverable conflict message on `BOOKING_CONFLICT` while preserving remaining slots. |

## Target file additions

```text
applications/generic/temuriset/applications/temuriset-api/
├── app/whatsapp/service/
│   ├── concierge_tools.py               # 7 Flow 2 domain tools (discovery, TKT, docs, scheduling)
│   └── principal_resolver.py            # Live Principal re-resolution & capability check per linked chat
└── tests/
    ├── unit/whatsapp/test_concierge_disclosure_and_scheduling.py
    └── integration/whatsapp/test_concierge_e2e_loopback.py
```

## Delivery sequence

1. Implement `principal_resolver.py` to re-resolve live `Principal` from `whatsapp_account_links` and drop privileges immediately if an account is suspended or membership revoked.
2. Implement read-only tools (`search_public_innovations`, `get_innovation_details`, `get_innovation_tkt_readiness`, `get_innovation_documents`, `get_pitch_schedule_context`) with compact `≤ 4 KiB` projected outputs.
3. Implement `MUTATING` scheduling tools (`propose_meeting_slots`, `accept_meeting_slot`) wired through Slice `070`'s `whatsapp_pending_confirmations` gate and `SchedulingService`.
4. Register all 7 tools in `ToolRegistry` and run unit + loopback Postgres E2E tests.

## Verification & evidence

- Unit tests: TKT `null` → `"Belum ditentukan"`, guest vs. registered ungranted vs. granted vs. revoked document access, zero private filenames/bytes exposed, suspended account privilege drop, unapproved pitch honest handoff, timezone formatting.
- Integration tests (`test_concierge_e2e_loopback.py`): real Postgres + `app.worker` + `loopback-llm` + `loopback-gateway` covering alert follow-up → TKT Q&A → granted document check → meeting slot proposal & acceptance with duplicate confirmation replay and `BOOKING_CONFLICT` recovery.
- Standard gates: `make check`, `check_traceability.py`.
