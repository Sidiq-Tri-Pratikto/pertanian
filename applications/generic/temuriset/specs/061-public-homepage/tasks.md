# Tasks: 061 · Public homepage and monthly stars

**Input**: Design documents from `applications/generic/temuriset/specs/061-public-homepage/` (`spec.md`, `plan.md`) and `.specify/memory/constitution.md`
**Prerequisites**: Specs `006`, `018`, `019`, `030`, `031`, `047`, `050`, `051`, `056`, `057` merged on `main`

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]` Monthly Stars & Public Homepage, `[US2]` Innovation Card, Fallback Cover & Public Signals, `[US3]` Investor Bookmark & 8-Dimension Match Flip)

---

## Phase 1: Setup (Shared Assets & Contract Wiring)

- [X] T001 [P] Add local decorative fallback cover artwork in `applications/generic/temuriset/applications/temuriset-web/public/innovation-placeholder.webp` and homepage visual asset in `applications/generic/temuriset/applications/temuriset-web/public/homepage-workbench.webp`
- [X] T002 [P] Add required UI icons (`bookmark`, `catalogue`, `globe`, `home`, `star`, `chat`, `banknote`, `building`, `user`, `info`, `refresh`) in `applications/generic/temuriset/applications/temuriset-web/src/components/tr/Icon.tsx`

---

## Phase 2: Foundational (Additive Migrations & Owner Disclosure Settings)

**Purpose**: Additive, lock-free expand-only PostgreSQL migrations (`0028`–`0032`) and owner-controlled disclosure settings that all user stories depend on.

- [X] T003 Create expand-only migration `0028_saved_item_actor.py` adding nullable `saved_items.saved_by_account_id`, composite index, and personal-party backfill in `applications/generic/temuriset/applications/temuriset-api/migrations/versions/0028_saved_item_actor.py`
- [X] T004 Create expand-only migration `0029_public_project_funding.py` adding nullable `invention_public_pages.funding_budget_id` in `applications/generic/temuriset/applications/temuriset-api/migrations/versions/0029_public_project_funding.py`
- [X] T005 Create expand-only migration `0030_public_card_credits_activity.py` adding nullable `creator_name`, `institution_name`, and `show_pitching_activity` (default `false`) on `invention_public_pages` in `applications/generic/temuriset/applications/temuriset-api/migrations/versions/0030_public_card_credits_activity.py`
- [X] T006 Create expand-only migration `0031_recent_invention_saves.py` indexing `saved_items (subject_type, created_at)` in `applications/generic/temuriset/applications/temuriset-api/migrations/versions/0031_recent_invention_saves.py`
- [X] T007 Create expand-only migration `0032_public_page_funding_scope.py` adding `show_funding_on_public_pages` (default `false`) on `invention_public_pages` in `applications/generic/temuriset/applications/temuriset-api/migrations/versions/0032_public_page_funding_scope.py`
- [X] T008 Update SQLAlchemy models for `saved_items` and `invention_public_pages` in `applications/generic/temuriset/applications/temuriset-api/app/discovery/repository/sqlalchemy/models.py` and `applications/generic/temuriset/applications/temuriset-api/app/portfolio/repository/sqlalchemy/models.py`
- [X] T009 [P] Add SQL subquery helper `suspended_listing_ids` in `applications/generic/temuriset/applications/temuriset-api/app/moderation/repository/sqlalchemy/repository.py` and `applications/generic/temuriset/applications/temuriset-api/app/moderation/service/suspension.py`
- [X] T010 [P] Add `eligible_project_funding` helper in `applications/generic/temuriset/applications/temuriset-api/app/needs/repository/sqlalchemy/repository.py`
- [X] T011 Update `PublicPageRequest`, `PublicPageSettings`, and `PortfolioService.set_public_page` for optional `creator_name`, `institution_name`, `show_pitching_activity`, `funding_budget_id`, and `show_funding_on_public_pages` in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/model/schema.py` and `applications/generic/temuriset/applications/temuriset-api/app/portfolio/service/service.py`
- [X] T012 Update owner public-page form controls in `applications/generic/temuriset/applications/temuriset-web/src/features/portfolio/PublicPageForm.tsx` and tests in `applications/generic/temuriset/applications/temuriset-web/tests/public-page.test.tsx`

---

## Phase 3: User Story 1 — Public Homepage & Monthly Stars (`[US1]`, Priority: P1)

**Goal**: Guests and signed-in investors land on `/` and `/en` showing "Stars of the month" ranked by qualifying Jakarta calendar-month investor saves, with a prominent catalogue entry and maker prompt; signed-in inventors still redirect to `/home`.

**Independent Test**: Seed 0, 1, 2, and 4 public innovations with saves across Jakarta month/year boundaries, demo/self exclusions, and verify `GET /api/v1/teasers/inventions?selection=monthly` and `/` / `/en` rendering.

- [X] T013 [US1] Implement `ranked_partner_saves(monthly=...)` with Asia/Jakarta month boundary, verified non-demo investor deduplication, and self/managing-org exclusions in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/repository/sqlalchemy/trending.py`
- [X] T014 [US1] Implement `verified_invention_save_count` and attributable `saved_by_account_id` persistence in `applications/generic/temuriset/applications/temuriset-api/app/discovery/repository/sqlalchemy/repository.py`, `applications/generic/temuriset/applications/temuriset-api/app/discovery/service/service.py`, and `applications/generic/temuriset/applications/temuriset-api/app/discovery/router.py`
- [X] T015 [US1] Implement `pitching_investor_count` active pitching SQL helper in `applications/generic/temuriset/applications/temuriset-api/app/scheduling/repository/sqlalchemy/public_activity.py`
- [X] T016 [US1] Implement `supporting_investor_counts` and `portfolio_history` in `applications/generic/temuriset/applications/temuriset-api/app/relationships/repository/sqlalchemy/repository.py` and `applications/generic/temuriset/applications/temuriset-api/app/relationships/service/service.py`
- [X] T017 [US1] Implement shared `_public_pages()` / `_public_card_query()` / `recent_public_pages(monthly=...)` and expose `GET /api/v1/teasers/inventions?selection=monthly` (`Cache-Control: no-store`) with consistent numeric `0` for `pitching_investor_count` in `applications/generic/temuriset/applications/temuriset-api/app/portfolio/repository/sqlalchemy/repository.py`, `applications/generic/temuriset/applications/temuriset-api/app/subscriptions/service/service.py`, and `applications/generic/temuriset/applications/temuriset-api/app/subscriptions/router.py`
- [X] T018 [P] [US1] Add backend integration tests for monthly ranking, Jakarta boundaries, pitching counts, and portfolio partnerships in `applications/generic/temuriset/applications/temuriset-api/tests/integration/portfolio/test_homepage_trending.py`, `applications/generic/temuriset/applications/temuriset-api/tests/integration/portfolio/test_public_page.py`, `applications/generic/temuriset/applications/temuriset-api/tests/integration/scheduling/test_public_pitch_activity.py`, `applications/generic/temuriset/applications/temuriset-api/tests/integration/relationships/test_homepage_investors.py`, and `applications/generic/temuriset/applications/temuriset-api/tests/unit/relationships/test_investor_count.py`
- [X] T019 [US1] Update root page `/` and `/en` session routing (guest & investor see `HomepageView`, signed-in inventor redirects to `/home`), safe `/cari` entry before Spec 062, and bilingual `homepage` copy in `applications/generic/temuriset/applications/temuriset-web/src/app/page.tsx`, `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/id.ts`, `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/en.ts`, and `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/locale.ts`
- [X] T020 [US1] Implement `HomepageView`, `LanguageLink`, and scoped styles in `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/HomepageView.tsx`, `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/LanguageLink.tsx`, and `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/homepage.module.css`

---

## Phase 4: User Story 2 — Innovation Card, 16:9 Fallback Cover & Activity Tooltips (`[US2]`, Priority: P1)

**Goal**: Consistent homepage innovation cards with 16:9 photo or labelled teal fallback illustration, sector/TKT overlay, funding strip, portfolio track record with tooltip, and three-cell activity bar (`Disimpan`, `Diskusi`, `Pendukung ⓘ`) displaying consistent `0` counts and hover/focus/tap tooltips.

**Independent Test**: Render cards with a valid photo, absent photo, and failed photo request; verify 16:9 aspect ratio, "Ilustrasi"/"Illustration" fallback label, consistent numeric `0`, and keyboard/hover/tap tooltips with zero axe violations.

- [X] T021 [P] [US2] Implement locale-aware funding formatter in `applications/generic/temuriset/applications/temuriset-web/src/features/needs/fundingAmount.ts` and compact `TktBadge` support in `applications/generic/temuriset/applications/temuriset-web/src/components/tr/TktBadge.tsx`
- [X] T022 [P] [US2] Implement static `PortfolioTrackRecord` with sibling hover/focus/tap info tooltip in `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/PortfolioTrackRecord.tsx` and `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/trackRecord.module.css`
- [X] T023 [US2] Implement `InnovationCard` front face (16:9 cover + fallback illustration + `onError` handling, sector/TKT overlay, 3-line summary, credit/institution/track record, funding strip, 3-cell activity strip with `0` counts and tooltips, footer bookmark & detail actions) in `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/InnovationCard.tsx`

---

## Phase 5: User Story 3 — Investor Bookmark & 8-Dimension Card Flip (`[US3]`, Priority: P2)

**Goal**: Authenticated verified investors can toggle bookmarks (guests redirect via localized sign-in and return to `#inovasi-{id}`) and flip eligible cards to inspect overall and 8-aspect mandate fit scores with accessible focus management and Escape return.

**Independent Test**: Verify `GET /api/v1/homepage/matches` and filtered `GET /api/v1/saved-items?invention_id=...` enforce investor/party isolation; verify card flip focus movement, inert hidden face, Escape restoration, and bookmark toggle persistence.

- [X] T024 [US3] Implement `HomepageMatchResponse`, `MatchingService.homepage_matches`, and `GET /api/v1/homepage/matches` (`Cache-Control: private, no-store`) in `applications/generic/temuriset/applications/temuriset-api/app/matching/model/schema.py`, `applications/generic/temuriset/applications/temuriset-api/app/matching/service/service.py`, and `applications/generic/temuriset/applications/temuriset-api/app/matching/router.py`
- [X] T025 [US3] Extend `GET /api/v1/saved-items` with optional `acting_party_id` and repeated `invention_id` filtering (`Cache-Control: private, no-store`) in `applications/generic/temuriset/applications/temuriset-api/app/discovery/router.py`, `applications/generic/temuriset/applications/temuriset-api/app/discovery/service/service.py`, and `applications/generic/temuriset/applications/temuriset-api/app/discovery/repository/sqlalchemy/repository.py`
- [X] T026 [P] [US3] Add backend integration and isolation tests in `applications/generic/temuriset/applications/temuriset-api/tests/integration/matching/test_homepage_matches.py`, `applications/generic/temuriset/applications/temuriset-api/tests/integration/discovery/test_discovery.py`, `applications/generic/temuriset/applications/temuriset-api/tests/integration/moderation/test_suspension.py`, and `applications/generic/temuriset/applications/temuriset-api/tests/integration/test_isolation.py`
- [X] T027 [P] [US3] Implement server helpers `readPublicMatches`, `readSavedInventions`, `InventionBookmark`, and icon-only mode on `SaveButton` in `applications/generic/temuriset/applications/temuriset-web/src/features/discovery/readPublicMatches.ts`, `applications/generic/temuriset/applications/temuriset-web/src/features/discovery/readSavedInventions.ts`, `applications/generic/temuriset/applications/temuriset-web/src/features/discovery/InventionBookmark.tsx`, and `applications/generic/temuriset/applications/temuriset-web/src/features/discovery/SaveButton.tsx`
- [X] T028 [US3] Wire reverse-face 8-aspect flip stage, `inert` management, focus restoration, and Escape handling in `applications/generic/temuriset/applications/temuriset-web/src/views/homepage/InnovationCard.tsx` and `applications/generic/temuriset/applications/temuriset-web/src/app/page.tsx`

---

## Phase 6: Polish, Contracts, E2E & Release Verification

- [X] T029 Regenerate OpenAPI contract (`applications/generic/temuriset/contracts/openapi.json`) and TypeScript API types (`applications/generic/temuriset/applications/temuriset-web/src/api/schema.generated.ts`)
- [X] T030 Add/update frontend unit, page, accessibility, and E2E tests in `applications/generic/temuriset/applications/temuriset-web/tests/pages.test.tsx`, `applications/generic/temuriset/applications/temuriset-web/tests/discovery.test.tsx`, `applications/generic/temuriset/applications/temuriset-web/tests/i18n.test.tsx`, `applications/generic/temuriset/applications/temuriset-web/e2e/routes.ts`, and `applications/generic/temuriset/applications/temuriset-web/e2e/overflow.spec.ts`
- [X] T031 Update `applications/generic/temuriset/specs/061-public-homepage/spec.md` status to `Built, awaiting review` and run full local checks (`make check`, `make e2e`, `deployment/temuriset/tests/migration_compat.sh`, `check_traceability.py`)
- [ ] T032 Verify running locally (API + web) and apply additive migrations `0028`–`0032` to Neon production DB (`TemuRiset / production / neondb`), open PR via `github-pr-create`, verify Vercel Preview + all GitHub Actions CI green, squash-merge to `main`, and smoke-test production deployment
