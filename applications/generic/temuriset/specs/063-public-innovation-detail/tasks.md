# Tasks: 063 · Public and signed-in investor innovation detail

**Input**: Design documents from `applications/generic/temuriset/specs/063-public-innovation-detail/` (`spec.md`, `plan.md`) and `.specify/memory/constitution.md`
**Prerequisites**: Specs `010`, `046`, `050`, `051`, `052`, `053`, `056`, `057`, `060`, `062` merged on `main` (no new DB migration required)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]` Enriched Public & Signed-In API Projections, `[US2]` Guest Public Detail, Track Record, Sample Email & Clean Inline Validation, `[US3]` Signed-In Investor Due-Diligence Brief on `/temuan/[id]` & `/inventions/[id]`)

---

## Phase 1: Setup & Shared UI Controls

- [X] T001 [P] Add localized sample email preview screenshots in `applications/generic/temuriset/applications/temuriset-web/public/email-examples/follow-id.png`, `follow-en.png`, `digest-id.png`, and `digest-en.png`
- [X] T002 [P] Update `Field.tsx` and `ChoiceGroup.tsx` to omit `(wajib)` / `(required)` suffixes and render inline red validation errors directly beneath inputs, and add accessible scroll-region support to `Dialog.tsx` in `applications/generic/temuriset/applications/temuriset-web/src/components/tr/Field.tsx`, `ChoiceGroup.tsx`, and `Dialog.tsx`
- [X] T003 [P] Add bilingual `teaser` (public detail, innovator profile link, investor due-diligence sections) copy in `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/id.ts` and `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/en.ts`

---

## Phase 2: User Story 1 — Enriched Public & Signed-In API Projections (`[US1]`, Priority: P1)

**Goal**: Both `GET /api/v1/teasers/inventions/{id}` and `GET /api/v1/inventions/{id}/public` return live `portfolio_partnership_count`, `saved_count`, `pitching_investor_count`, and `supporting_investor_count`; public-page-enabled teasers expose `managing_party_id` while investor-news-only teasers keep `managing_party_id` and activity withheld; public updates break same-timestamp ties deterministically.

**Independent Test**: Run `test_subscriptions.py` verifying public-page teasers include `managing_party_id`, `portfolio_partnership_count`, and live counts while `follow_enabled=false` teasers keep them withheld, and `GET /api/v1/inventions/{id}/public` includes live counts.

- [X] T004 [US1] Add `public_cards_by_ids` in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/repository/sqlalchemy/repository.py` and deterministic tie-breaking on `published_updates` in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/service/updates.py`
- [X] T005 [US1] Extend `PublicInventionResponse` in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/model/schema.py` and enrich `GET /api/v1/inventions/{id}/public` in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/router.py`
- [X] T006 [US1] Extend `TeaserResponse` in `applications/generic/temuriset/applications/temuriset-api/app/subscriptions/model/schema.py` and enrich `SubscriptionService.teaser` (withholding `managing_party_id` & activity when `follow_enabled=false`) in `applications/generic/temuriset/applications/temuriset-api/app/subscriptions/service/service.py`
- [X] T007 [US1] Update backend integration tests in `applications/generic/temuriset/applications/temuriset-api/tests/integration/subscriptions/test_subscriptions.py` and regenerate `contracts/openapi.json` & `src/api/schema.generated.ts`

---

## Phase 3: User Story 2 — Guest Public Detail, Track Record, Sample Email & Follow Form (`[US2]`, Priority: P1)

**Goal**: Guests opening `/temuan/[id]` or `/en/inventions/[id]` see the revamped public story, innovator credit card with `PortfolioTrackRecord` (hover/focus/tap tooltip) and **Lihat profil inovator** button, compact `DetailActivity` bar (`0` when zero/undisclosed), up to three newest public updates, sample single-innovation email dialog without network calls, single-innovation follow form with clean labels & inline red validation, and localized 404 fallback.

**Independent Test**: Render `TeaserView` (with public page enabled, investor-news-only, unavailable/404, and alternate locale); verify innovator profile CTA href with `?dari=`, track record tooltip, sample email modal, and zero axe violations.

- [X] T008 [P] [US2] Build `EmailExample` modal viewer and styles in `applications/generic/temuriset/applications/temuriset-web/src/features/subscriptions/EmailExample.tsx` and `emailExample.module.css`, and wire `kind="follow"` preview inside `applications/generic/temuriset/applications/temuriset-web/src/features/subscriptions/FollowForm.tsx`
- [X] T009 [P] [US2] Create `DetailActivity`, `UnavailableDetail`, and scoped detail stylesheet in `applications/generic/temuriset/applications/temuriset-web/src/views/subscriptions/DetailActivity.tsx`, `UnavailableDetail.tsx`, and `detail.module.css`
- [X] T010 [US2] Revamp `TeaserView` with innovator credit card (`PortfolioTrackRecord` + **Lihat profil inovator** CTA), `DetailActivity`, search-preserving back link, up to 3 public updates, investor benefits panel, and `UnavailableDetail` fallback in `applications/generic/temuriset/applications/temuriset-web/src/views/subscriptions/TeaserView.tsx`

---

## Phase 4: User Story 3 — Signed-In Investor Due-Diligence Brief (`[US3]`, Priority: P1)

**Goal**: Signed-in verified non-owner investors visiting `/temuan/[id]`, `/en/inventions/[id]`, or `/inventions/[id]` automatically receive `InvestorInventionView` combining the public showcase with mandate fit (`ScoreBreakdown`), deep product brief, full 9-step TKT progress bar, current & planned measured facts with `FactSource`, people/stewards/rights claims, interactive bookmark toggle, and innovator profile link.

**Independent Test**: Render `InvestorInventionView` and `InventionView` as a signed-in investor (with and without active mandates) vs signed-in owner; verify deep due-diligence sections, save button, innovator profile CTA, absence of guest sign-up box, and zero axe violations.

- [X] T011 [US3] Implement `InvestorInventionView` in `applications/generic/temuriset/applications/temuriset-web/src/views/subscriptions/InvestorInventionView.tsx`
- [X] T012 [US3] Wire session-aware investor upgrade in `applications/generic/temuriset/applications/temuriset-web/src/app/temuan/[id]/page.tsx`, `applications/generic/temuriset/applications/temuriset-web/src/app/inventions/[id]/page.tsx`, and `applications/generic/temuriset/applications/temuriset-web/src/views/portfolio/InventionViews.tsx`

---

## Phase 5: Tests, Verification & Release

- [X] T013 Update frontend tests (`tests/public-page.test.tsx`, `tests/public-updates.test.tsx`, `tests/portfolio.test.tsx`, `tests/components.test.tsx`, `tests/i18n.test.tsx`, `tests/subscriptions.test.tsx`, `e2e/investor-digest.spec.ts`, `e2e/j05-relationship.spec.ts`) to verify guest detail, investor due-diligence view, clean labels without `(wajib)`/`(required)`, innovator profile CTA, and zero axe violations
- [X] T014 Update `applications/generic/temuriset/specs/063-public-innovation-detail/spec.md` status to `Built, awaiting review` and run full local verification (`make check` API + Web, `make build`, Playwright E2E on `/temuan/[id]` & `/en/inventions/[id]` & `investor-digest`/`portfolio`/`j05-relationship`, `pre-commit`, `check_traceability.py`)
- [ ] T015 Open PR via `github-pr-create`, verify all CI/CD and Vercel Preview checks are green, squash-merge into `main`, and smoke-test live production deployment
