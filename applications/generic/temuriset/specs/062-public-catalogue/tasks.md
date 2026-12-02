# Tasks: 062 · Public innovation catalogue

**Input**: Design documents from `applications/generic/temuriset/specs/062-public-catalogue/` (`spec.md`, `plan.md`) and `.specify/memory/constitution.md`
**Prerequisites**: Spec `061` (`061-public-homepage`) merged on `main` (which already includes shared `InnovationCard`, `GET /api/v1/teasers/inventions/search`, and localized `/cari` ↔ `/en/search` route mapping)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]` Catalogue Search, Pagination & Bilingual Navigation, `[US2]` Shared Innovation Cards, Fallback Artwork & Investor Private Overlay)

---

## Phase 1: Setup & Shared Navigation Helpers

- [X] T001 [P] Add bilingual `publicSearch` copy dictionary entries in `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/id.ts` and `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/en.ts`
- [X] T002 [P] Implement shared URL query/page normalization and localized catalogue/detail href builders (`readPublicSearchParams`, `publicSearchHref`, `publicInventionHref`) in `applications/generic/temuriset/applications/temuriset-web/src/features/public-search/navigation.ts`
- [X] T003 [P] Create shared public journey navigation bar (`PublicNav`) with language switching, home button for guests, and investor workspace link (`Ruang investor`) for signed-in investors in `applications/generic/temuriset/applications/temuriset-web/src/views/public-journey/PublicNav.tsx`

---

## Phase 2: User Story 1 — Catalogue Search, Pagination & Bilingual Navigation (`[US1]`, Priority: P1)

**Goal**: Guests and signed-in users can browse all eligible public innovations at `/cari` and `/en/search`, search case-insensitively by title or credited creator name (trimming whitespace, literal punctuation, max 160 chars), paginate 12 per page with shareable URLs preserved across refresh and language switches, and distinguish empty results from unavailable search service.

**Independent Test**: Render `/cari` and `/en/search` with blank queries, matching queries, literal punctuation, page 2, empty page, empty catalogue, and API failures; verify shareable links, reset-to-all link, and language switch query preservation.

- [X] T004 [P] [US1] Create scoped stylesheet for search form, gallery grid (3 columns desktop, 1 column phone), empty/error notices, and pagination controls in `applications/generic/temuriset/applications/temuriset-web/src/views/public-search/search.module.css`
- [X] T005 [US1] Implement accessible GET search form (`PublicSearchForm`, `role="search"`, `name="q"`, `maxLength={160}`) in `applications/generic/temuriset/applications/temuriset-web/src/views/public-search/PublicSearchForm.tsx`
- [X] T006 [US1] Implement `PublicSearchView` with result summary (single-page total vs multi-page indicator), clear-to-all action, empty/unavailable states, pagination (`rel="prev"` / `rel="next"`), and shareable detail links in `applications/generic/temuriset/applications/temuriset-web/src/views/public-search/PublicSearchView.tsx`
- [X] T007 [P] [US1] Add localized loading skeleton route in `applications/generic/temuriset/applications/temuriset-web/src/app/cari/loading.tsx`

---

## Phase 3: User Story 2 — Shared Innovation Cards, Fallback Artwork & Investor Private Overlay (`[US2]`, Priority: P1)

**Goal**: Every catalogue item reuses the homepage `InnovationCard` (16:9 cover + labelled fallback illustration + sector/TKT overlay + funding + track record + 3-cell activity strip with `0` counts and tooltips), while signed-in verified investors receive batched saved state and 8-aspect mandate fit flip without failing the public gallery when private reads fail.

**Independent Test**: Render `/cari` as a guest, signed-in investor (with match scores and saved state), signed-in investor when private endpoints fail, and signed-in inventor (read-only public view without bookmark); verify zero axe violations and proper sign-in return anchors.

- [X] T008 [US2] Replace temporary `/cari` page with full server-rendered `SearchPage` calling `GET /api/v1/teasers/inventions/search`, batching `readSavedInventions` and `readPublicMatches` for signed-in investors only, and gracefully handling API errors in `applications/generic/temuriset/applications/temuriset-web/src/app/cari/page.tsx`
- [X] T009 [US2] Add comprehensive catalogue unit, page, fallback cover, investor overlay, and accessibility tests in `applications/generic/temuriset/applications/temuriset-web/tests/public-search.test.tsx` and update route-mapping tests in `applications/generic/temuriset/applications/temuriset-web/tests/i18n.test.tsx`

---

## Phase 4: Verification, E2E & Release

- [X] T010 Add `/cari` and `/en/search?q=innovation` to Playwright E2E coverage in `applications/generic/temuriset/applications/temuriset-web/e2e/routes.ts`
- [X] T011 Update `applications/generic/temuriset/specs/062-public-catalogue/spec.md` status to `Built, awaiting review` and run full local verification (`make check`, `make build`, `make e2e`, `pre-commit`, `check_traceability.py`, and local server smoke check)
- [ ] T012 Open PR via `github-pr-create`, verify all CI/CD and Vercel Preview checks are green, squash-merge into `main`, and verify live production deployment on `/cari` and `/en/search`
