# Tasks: 064 · Email updates guidance and per-innovation following

**Input**: Design documents from `applications/generic/temuriset/specs/064-email-subscription/` (`spec.md`, `plan.md`) and `.specify/memory/constitution.md`
**Prerequisites**: Specs `006`, `046`, `050`, `053`, `060`, `062`, `063` merged on `main` (no new DB migration required)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]` Two-Path Email Updates Guidance & Sample Email Preview, `[US2]` Remove Broad Anonymous Subscription Promos & Preserve Confirmation/Management Routes)

---

## Phase 1: Setup & Bilingual Copy

- [X] T001 [P] Update `subscribe` bilingual copy dictionary in `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/id.ts` and `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/en.ts`
- [X] T002 [P] Create scoped two-card layout stylesheet in `applications/generic/temuriset/applications/temuriset-web/src/views/subscriptions/subscribe.module.css`

---

## Phase 2: User Story 1 — Two-Path Email Updates Guidance & Sample Email Preview (`[US1]`, Priority: P1)

**Goal**: `/langganan` and `/en/subscribe` present two clear paths—following individual innovations without an account via `/cari` (`/en/search`) with an interactive single-innovation sample email preview (`EmailExample kind="follow"`), and creating an investor account (`/start` / `/en/start`) for broad tracking—without exposing an anonymous platform-wide topic signup form.

**Independent Test**: Render `SubscribeView` in Indonesian and English; verify both cards, catalogue/registration/sign-in hrefs, opening and closing the `follow` sample email modal with zero network requests, and zero axe violations.

- [X] T003 [US1] Replace anonymous topic signup form in `SubscribeView` with two-card guidance layout (`PublicNav`, `EmailExample kind="follow"`, catalogue CTA, investor account benefits & registration/sign-in CTAs) in `applications/generic/temuriset/applications/temuriset-web/src/views/subscriptions/SubscribeView.tsx`
- [X] T004 [US1] Remove anonymous platform-wide subscription promo from `StartView` in `applications/generic/temuriset/applications/temuriset-web/src/views/StartView.tsx` (homepage footer and `UnavailableDetail` already updated in Specs 061 and 063)

---

## Phase 3: User Story 2 — Preserved Confirmation/Management Flows, Tests & E2E (`[US2]`, Priority: P1)

**Goal**: Confirm `/langganan/konfirmasi`, `/langganan/atur`, `/en/subscribe/confirm`, `/en/subscribe/manage`, `ConfirmView`, `ManageView`, `FollowForm`, and RFC 8058 one-click unsubscribe keep full functionality and coverage, and update unit & Playwright E2E checks for the new guidance page.

**Independent Test**: Run `tests/subscriptions.test.tsx`, `tests/i18n.test.tsx`, `e2e/investor-digest.spec.ts`, `e2e/language.spec.ts`, and `axe`/`overflow`/`keyboard` on `/langganan` & `/en/subscribe`.

- [X] T005 [P] [US2] Update unit & bilingual tests in `applications/generic/temuriset/applications/temuriset-web/tests/subscriptions.test.tsx` and `applications/generic/temuriset/applications/temuriset-web/tests/i18n.test.tsx`
- [X] T006 [P] [US2] Update Playwright E2E routes and flows in `applications/generic/temuriset/applications/temuriset-web/e2e/routes.ts`, `applications/generic/temuriset/applications/temuriset-web/e2e/investor-digest.spec.ts`, and `applications/generic/temuriset/applications/temuriset-web/e2e/language.spec.ts`

---

## Phase 4: Verification & Release

- [X] T007 Update `applications/generic/temuriset/specs/064-email-subscription/spec.md` status to `Built, awaiting review` and run local checks (`make check`, `make build`, Playwright E2E on `/langganan`, `/en/subscribe`, `investor-digest`, `language`, `pre-commit`, `check_traceability.py`)
- [ ] T008 Open PR via `github-pr-create`, verify all CI/CD and Vercel Preview checks are green, squash-merge into `main`, and verify live production `/langganan` & `/en/subscribe`
