# TemuRiset roadmap

The base app (001, 002) ships navigation for both personas, the design system, the API contract and "Segera hadir" for everything else. This roadmap turns each planned feature into one small pull request with a written spec and plan, so work continues one PR at a time.

Authority: the constitution, then [`architecture.md`](architecture.md) for binding decisions, then the PRD for behaviour (links in [`docs/product/`](../product/README.md)).

## Pick up the next PR

For specs 055–060 start with [revamp-2-demo-feedback.md](revamp-2-demo-feedback.md): it assigns two tracks, sets the merge rules and gives the prompt for an AI agent.


1. Choose the lowest-numbered spec whose **Depends on** specs are merged. Read its `spec.md` and `plan.md`, then `architecture.md`.
2. Create the branch with the folder's exact name, for example `git checkout -b 009-inventions-api`. Spec Kit commands depend on that shape.
3. Run `speckit-tasks` to generate `tasks.md` against the code as it stands now. The plan's task outline is the input, not a substitute.
4. Run `speckit-implement`, test first. Port the prototype oracles the plan names before writing the code they check.
5. Flip what the spec's **Flips** line names, and nothing more.
6. Update the spec's **Status** line, run `make check` from the project folder, then `pr-generate-description`.

Never run `speckit-specify` on a seeded spec. `setup-plan.sh` keeps an existing `plan.md`, so `speckit-plan` is safe, but it is rarely needed. When a spec turns out wrong, change the spec in the same PR and say why in the description.

## Milestones

| Milestone | Specs | Outcome | Release |
|---|---|---|---|
| M0 Foundations | 001–005 | Base app, browser checks, capability guard, idempotency, audit, outbox and worker | R1 |
| M1 Identity and access | 006–008 | Email sign-in, personal and organization contexts, invitations, isolation tests | R1 |
| M2 Portfolio and evidence | 009–012 | Versioned inventions, private documents with grants, four-step editor | R1 |
| M3 Needs and funding | 013–015 | Project support budgets and one company raise linked to several inventions | R1 |
| M4 Partner intake | 016–017 | Partner profiles, versioned opportunities with typed requirements | R1 |
| M5 Discovery and matching | 018–021 | Search, explainable matching, golden fixtures F01–F06, labelled demo data | R1 |
| M6 Pitch submission | 022–024 | Preflight, template brief, idempotent submission, journey J01 to submitted | R1 |
| M7 Review and revisions | 025–026 | Decisions, itemized revision rounds, journey J03 | R1 |
| M8 Discussion and scheduling | 027–029 | Shared room, tasks, notifications, race-safe booking, journey J04 | R1 |
| M9 Relationships | 030–032 | Same-version confirmation, consent intersection, public profiles, journey J05 | R1 |
| M10 Governance | 033–035 | Optional organization review, moderation, privacy requests | R1 |
| M11 Portability and operations | 036–041 | Import and export, deployment, restore drills, benchmarks, accessibility audit, usability kit | R1 → R2 |
| M12 Gated adapters | 042–045 | Email, calendar, AI summary and hybrid retrieval, each behind its entry condition | R2 / L |
| Revamp 1 | 046–054 | Investor digest, visual system, finder, decision path, bilingual, public page, updates, follow, English app | R2 |
| Revamp 2: demo feedback | 055–060 | TKT, match breakdown, recommendations, investor finder by product, investor email; two parallel tracks, see [revamp-2-demo-feedback.md](revamp-2-demo-feedback.md) | R2 |
| Public journey redesign | 061–068 | Public homepage, catalogue, guest and investor innovation detail, subscription guidance, account entry, and innovator profile | R2 |
| WhatsApp AI assistant | 069–073 | Decoupled WhatsApp gateway foundation, guardrailed agent & token budgets, conversational onboarding & proactive alerts, investor concierge (TKT, docs, pitching), and extensible skills/scripts/MCP | R2 / L |

R1 is complete when the five journeys work with permissioned or visibly synthetic data, every R1 acceptance scenario has recorded evidence, the three compositions pass, and restore and migration are exercised (PRD section 24). A milestone outcome is never claimed from a front-end simulation.

## Public journey design handoff

Each page has its own specifications, implementation sequence and acceptance scenarios in English. The links cover the public browsing and account-entry journeys in both interface languages.

| Page | Routes | Design and delivery |
| --- | --- | --- |
| Homepage | `/` and `/en` | [061 specification](../../specs/061-public-homepage/spec.md) · [Plan](../../specs/061-public-homepage/plan.md) |
| Public innovation catalogue | `/cari` and `/en/search` | [062 specification](../../specs/062-public-catalogue/spec.md) · [Plan](../../specs/062-public-catalogue/plan.md) |
| Public and investor innovation detail | `/temuan/{id}`, `/en/inventions/{id}`, `/inventions/{id}` | [063 specification](../../specs/063-public-innovation-detail/spec.md) · [Plan](../../specs/063-public-innovation-detail/plan.md) |
| Email updates guidance | `/langganan` and `/en/subscribe` | [064 specification](../../specs/064-email-subscription/spec.md) · [Plan](../../specs/064-email-subscription/plan.md) |
| Registration | `/start` and `/en/start` | [065 specification](../../specs/065-registration/spec.md) · [Plan](../../specs/065-registration/plan.md) |
| Sign-in with a password or email code | `/start?masuk=1` and `/en/start?masuk=1` | [066 specification](../../specs/066-sign-in/spec.md) · [Plan](../../specs/066-sign-in/plan.md) |
| Verify an email code | `/start/kode` and `/en/start/code` | [067 specification](../../specs/067-email-verification/spec.md) · [Plan](../../specs/067-email-verification/plan.md) |
| Public innovator profile | `/profiles/{partyId}` and `/en/profiles/{partyId}` | [068 specification](../../specs/068-public-innovator-profile/spec.md) · [Plan](../../specs/068-public-innovator-profile/plan.md) |

## WhatsApp AI assistant handoff (069–073)

Split into five small, independently shippable PRs (`Size: S/M`), with expand-only migrations starting at `0035`. After `070` merges, `073` (extensible capabilities) can proceed in parallel with `071` → `072`. Knowledge Base / RAG is deferred to a follow-up spec (`074+`).

| Slice | Focus | Size | Depends on | Design and delivery |
| --- | --- | --- | --- | --- |
| 069 | Gateway foundation, webhook boundary, debounced worker & operator allowlist | M | `004, 005, 006, 007, 050` | [069 specification](../../specs/069-whatsapp-gateway-foundation/spec.md) · [Plan](../../specs/069-whatsapp-gateway-foundation/plan.md) · [ADRs](../../specs/069-whatsapp-gateway-foundation/research.md) |
| 070 | Zero-LLM fast paths, token budgets, scope guard & bounded agent loop | M | `069, 044` | [070 specification](../../specs/070-whatsapp-agent-guardrails/spec.md) · [Plan](../../specs/070-whatsapp-agent-guardrails/plan.md) |
| 071 | Guest vs. account onboarding, email OTP linking & proactive investor alerts | M | `070, 009, 018, 046, 051–053, 065, 067` | [071 specification](../../specs/071-whatsapp-onboarding-subscriptions/spec.md) · [Plan](../../specs/071-whatsapp-onboarding-subscriptions/plan.md) |
| 072 | Investor concierge: discovery, TKT completeness, documents & pitching scheduling | M | `071, 010, 023, 025, 027, 028, 055, 063, 068` | [072 specification](../../specs/072-whatsapp-investor-concierge/spec.md) · [Plan](../../specs/072-whatsapp-investor-concierge/plan.md) |
| 073 | Progressive-disclosure skills, allowlisted scripts, MCP client & future KB seam | S | `070` | [073 specification](../../specs/073-whatsapp-extensible-capabilities/spec.md) · [Plan](../../specs/073-whatsapp-extensible-capabilities/plan.md) |

## Dependency graph

```mermaid
flowchart TD
    B001[001 api-base] --> B002[002 web-shell] --> B003[003 browser-checks]
    B001 --> B004[004 capability-guard] --> B005[005 platform-core]
    B005 --> S006[006 accounts-sessions] --> S007[007 parties-workspaces]
    S007 --> S008[008 web-auth-context]
    B002 --> S008
    S007 --> S009[009 inventions-api] --> S010[010 documents-api]
    S008 --> S011[011 web-portfolio-editor]
    S009 --> S011
    S010 --> S012[012 web-documents]
    S011 --> S012
    S009 --> S013[013 support-requests-api]
    S009 --> S014[014 funding-requests-api]
    S013 --> S015[015 web-support-funding]
    S014 --> S015
    S011 --> S015
    S007 --> S016[016 partner-intake-api] --> S017[017 web-partner-mandate]
    S008 --> S017
    S013 --> S018[018 discovery-api]
    S014 --> S018
    S016 --> S018
    S013 --> S019[019 matching-engine]
    S014 --> S019
    S016 --> S019
    S018 --> S020[020 web-discovery-matches]
    S019 --> S020
    S017 --> S020
    S019 --> S021[021 demo-fixtures]
    S010 --> S021
    S019 --> S022[022 preflight-brief-api]
    S010 --> S022
    S022 --> S023[023 pitch-submission-api]
    S023 --> S024[024 web-preflight-submit]
    S020 --> S024
    S012 --> S024
    S023 --> S025[025 decisions-revisions-api] --> S026[026 web-pitch-workspace]
    S024 --> S026
    S025 --> S027[027 discussion-notifications-api]
    S025 --> S028[028 scheduling-api]
    S027 --> S029[029 web-discussion-schedule]
    S028 --> S029
    S026 --> S029
    S028 --> S030[030 partnerships-api] --> S031[031 public-profiles-api]
    S014 --> S030
    S031 --> S032[032 web-relationship-profile]
    S029 --> S032
    S023 --> S033[033 organization-review]
    S011 --> S033
    S010 --> S034[034 moderation-privacy-api] --> S035[035 web-settings-privacy]
    S018 --> S034
    S023 --> S034
    S008 --> S035
    S026 --> S035
    S016 --> S036[036 import-export-api]
    S010 --> S036
    B003 --> S037[037 deploy-release] --> S038[038 backup-restore]
    S037 --> S039[039 benchmarks]
    S021 --> S039
    S032 --> S040[040 accessibility-audit] --> S041[041 usability-kit]
    S035 --> S040
    S027 --> S042[042 email-adapter]
    S037 --> S042
    S028 --> S043[043 calendar-adapter]
    S022 --> S044[044 ai-summary-adapter]
    S039 --> S045[045 hybrid-retrieval]
```

Specs that share no dependency can run in parallel: after 007, the portfolio line (009–012), partner intake (016–017) and the browser checks (003) proceed independently; after 019, demo fixtures (021) and preflight (022) do too.

## Journeys

The five journeys from the application handoff become end-to-end Playwright tests, each owned by the spec that completes it.

| Journey | Owner | Earlier specs build its parts |
|---|---|---|
| J01 independent inventor to a submitted project pitch | 024 | 009–013, 016, 019–022 |
| J02 one company raise linked to two inventions | 024 | 014, 015, 019, 020 |
| J03 revision, answers, resubmission and approval | 026 | 025 |
| J04 slot alternatives, conflict and replacement | 029 | 028 |
| J05 correction and same-version confirmation with consent | 032 | 030, 031 |

## Spec format

Each `specs/NNN-name/` holds `spec.md` (what and why, in the Spec Kit template) and `plan.md` (how: contracts, tables, files, tests, task outline). The header of `spec.md` carries:

| Field | Meaning |
|---|---|
| **Status** | `Built, awaiting review`, `Seeded, not started`, `In progress`, `Merged` |
| **Depends on** | Specs that must be merged first |
| **Size** | S up to a day, M up to three days, L up to a week; split anything larger |
| **Covers** | PRD and handoff IDs this spec delivers or carries evidence for: FR, AC, UX, S, J |
| **Flips** | Manifest capability, adapter or web registry entries this PR may change |

`traceability.md` is generated from the **Covers** lines:

```bash
python3 docs/roadmap/check_traceability.py          # fails if any requirement has no home
python3 docs/roadmap/check_traceability.py --write  # rewrites traceability.md
```

## What is proven today

Base and M0: API unit and integration tests against Postgres, web lint, types, unit, page and axe tests in jsdom, a production build, and Chromium checks of every base route at 320, 360, 768 and 1280 px (overflow, 200% text, axe with contrast, keyboard focus) in CI. M0 adds the capability guard and startup configuration checks, and the platform core: idempotency with one effect under 20 parallel retries, operation status, append-only audit, a transactional outbox and a worker with retries and backoff, all proven against Postgres with test-only routes. M1 adds sign-in with emailed codes, organizations and acting context; M2 adds inventions with immutable versions and private documents with scanning, grants and a download gateway, with the editor and documents in the web app. No feature, account, document, match, pitch, meeting or relationship exists. All 72 acceptance scenarios remain **NOT RUN**, as PRD section 23 requires.
