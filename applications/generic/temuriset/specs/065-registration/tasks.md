# Tasks: 065 · Registration

**Input**: Design documents from `applications/generic/temuriset/specs/065-registration/` (`spec.md`, `plan.md`) and `.specify/memory/constitution.md`
**Prerequisites**: Specs `006`, `007`, `008`, `035`, `047`, `050` merged on `main` (adds expand-only migration `0033`)

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story mapping (`[US1]` Password Hashing, Browser-Bound Signup & Migration `0033`, `[US2]` Four-Field Registration Form & EntryShell, `[US3]` Post-Verification Profile Prompt & Account Display Name Consistency)

---

## Phase 1: Setup & Expand-Only Database Migration

- [X] T001 Create expand-only migration `0033_verified_account_passwords.py` adding nullable `accounts.password_hash`, `email_codes.pending_password_hash`, `email_codes.browser_token_sha256`, and `password_login_attempts` table + indexes in `applications/generic/temuriset/applications/temuriset-api/migrations/versions/0033_verified_account_passwords.py`
- [X] T002 [P] Update SQLAlchemy models and domain models (`AccountRecord`, `EmailCodeRecord`, `PasswordLoginAttemptRecord`, `AccountModel`, `EmailCodeModel`) and test table cleanup in `applications/generic/temuriset/applications/temuriset-api/app/identity/repository/sqlalchemy/models.py`, `app/identity/model/models.py`, and `tests/integration/conftest.py`

---

## Phase 2: User Story 1 — Password Hashing & Browser-Bound Signup (`[US1]`, Priority: P1)

**Goal**: `POST /api/v1/auth/code` with `purpose="sign_up"` accepts an optional 12–128 character Unicode password, hashes it with salted scrypt verifier, binds pending signup to the initiating browser via an HttpOnly `tr_password_signup` cookie, preserves existing accounts unchanged on duplicate-email signup, supports signup resend without re-sending plaintext passwords, persists `password_hash` only after successful verification in `POST /api/v1/auth/verify`, and clears `password_hash` on privacy erasure.

**Independent Test**: Run `test_passwords.py` registration tests covering valid signup, duplicate display names, case-normalized duplicate email preserving existing credentials, 11/12/128/129 password boundaries, wrong-browser cookie rejection, resend preserving pending hash, and `migration_compat.sh` (`0032` → `0033`).

- [X] T003 [P] [US1] Implement salted password hashing and constant-time verification helper in `applications/generic/temuriset/applications/temuriset-api/app/identity/service/passwords.py`
- [X] T004 [US1] Extend `CodeRequest` (`password` 12–128 Unicode chars, `resend` flag, validator restricting password to initial `sign_up`) in `applications/generic/temuriset/applications/temuriset-api/app/identity/model/schema.py`
- [X] T005 [US1] Add advisory identity locking, pending password/browser-token cleanup on consume, and `password_hash` clearing on privacy erasure in `applications/generic/temuriset/applications/temuriset-api/app/identity/repository/sqlalchemy/repository.py`
- [X] T006 [US1] Update `IdentityService.request_code` and `verify` + `/auth/code` and `/auth/verify` router cookie binding (`tr_password_signup`) in `applications/generic/temuriset/applications/temuriset-api/app/identity/service/service.py` and `app/identity/router.py`
- [X] T007 [US1] Add backend registration password integration tests in `applications/generic/temuriset/applications/temuriset-api/tests/integration/identity/test_passwords.py` and regenerate `contracts/openapi.json` & `src/api/schema.generated.ts`

---

## Phase 3: User Story 2 — Four-Field Registration Form & EntryShell (`[US2]`, Priority: P1)

**Goal**: `/start` and `/en/start` present exactly four fields in order—Name, Email, Password (12–128 chars, `new-password` autofill, pasteable), and Persona (`Inovator`/`Investor` or `Inventor`/`Investor`)—inside `EntryShell`, with clean labels free of `(wajib)`/`(required)` suffixes, red inline validation beneath each invalid input, automatic locale/browser-timezone capture, and validated return preservation.

**Independent Test**: Render `/start` and `/en/start` in `pages.test.tsx`, `i18n.test.tsx`, `auth.test.tsx`, and Playwright E2E `auth.spec.ts` & `language.spec.ts`; verify field order, validation errors, persona pre-selection, no organization/timezone inputs, and zero axe violations.

- [X] T008 [P] [US2] Create shared `EntryShell` layout and scoped styles (`entry.module.css`) in `applications/generic/temuriset/applications/temuriset-web/src/views/public-journey/EntryShell.tsx` and `entry.module.css`
- [X] T009 [P] [US2] Add `type?: 'password'` support on `TextField.tsx`, `busy` support on `ErrorSummary.tsx`, `returnTo` propagation on `DemoPanel.tsx`, and shared `safeReturn` export in `session.ts`
- [X] T010 [P] [US2] Update bilingual `start` copy in `applications/generic/temuriset/applications/temuriset-web/src/features/i18n/id.ts` and `en.ts`, plus `app-en/core.ts` keys
- [X] T011 [US2] Upgrade `StartView.tsx` registration mode to the four-field form (`Nama`, `Email`, `Kata sandi`, `Inovator`/`Investor`) inside `EntryShell` with automatic browser time zone & locale handoff (preserving email-code sign-in mode until Spec 066) in `applications/generic/temuriset/applications/temuriset-web/src/views/StartView.tsx` and `src/app/start/page.tsx`

---

## Phase 4: User Story 3 — Post-Verification Profile Prompt & Account Consistency (`[US3]`, Priority: P2)

**Goal**: After signup verification completes, display a dismissible invitation banner (`ProfilePrompt`) to complete profile details in `/settings`, and standardize account display-name copy (`Nama`) across `/settings` and `AccountForms`.

**Independent Test**: Verify `ProfilePromptProvider` mounts in `layout.tsx`, displays after signup verification (and dismisses cleanly via **Nanti** / **Later**), and `SettingsView`/`AccountForms` tests pass.

- [X] T012 [P] [US3] Create dismissible `ProfilePromptProvider` & `useProfilePrompt` in `applications/generic/temuriset/applications/temuriset-web/src/features/ProfilePrompt.tsx`, mount in `src/app/layout.tsx`, and trigger on signup verification in `src/views/CodeView.tsx`
- [X] T013 [P] [US3] Standardize display-name label (`Nama`) in `applications/generic/temuriset/applications/temuriset-web/src/features/AccountForms.tsx` and `src/views/SettingsView.tsx`

---

## Phase 5: Tests, Neon Migration & Release Verification

- [X] T014 Update frontend unit/page/E2E tests (`tests/pages.test.tsx`, `tests/i18n.test.tsx`, `tests/auth.test.tsx`, `tests/demo.test.tsx`, `e2e/auth.spec.ts`, `e2e/language.spec.ts`, `e2e/routes.ts`)
- [X] T015 Update `applications/generic/temuriset/specs/065-registration/spec.md` status to `Built, awaiting review`, run local `make check` (API + Web), `make build`, `deployment/temuriset/tests/migration_compat.sh` (`0032` → `0033`), Playwright E2E (`auth.spec.ts`, `language.spec.ts`, `/start` & `/en/start`), `pre-commit`, and `check_traceability.py`
- [ ] T016 Apply expand-only migration `0032:0033` to Neon production DB (`TemuRiset / production / neondb`), open PR via `github-pr-create`, verify all CI/CD and Vercel Preview checks are green, squash-merge into `main`, and verify live production `/start` & `/en/start`
