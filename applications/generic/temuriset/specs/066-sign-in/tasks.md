# Tasks: 066 · Sign-in with a password or email code

**Input**: [spec.md](spec.md), [plan.md](plan.md)
**Branch**: `066-sign-in`
**Prerequisites**: Spec `065-registration` merged (`0033_verified_account_passwords.py` applied).

## Phase 1: Backend Password Sign-In & Equivalent Credential Handling

- [x] T001 Add `APP_INVALID_CREDENTIALS` error code and localized ID/EN public messages in `applications/temuriset-api/app/core/errors/codes.py` and `applications/temuriset-api/app/core/errors/public.py`.
- [x] T002 Add `PasswordLoginRequest` schema in `applications/temuriset-api/app/identity/model/schema.py` (normalized email, bounded 1–128 char password).
- [x] T003 Add serialized per-email (5 / 15 min) and per-address (20 / 15 min) rate-limit checks and failure recording (`password_limit`, `record_password_failure`) in `applications/temuriset-api/app/identity/repository/sqlalchemy/repository.py`.
- [x] T004 Implement `InvalidCredentialsError`, password-specific `RateLimitedError(..., password=True)`, and `IdentityService.password_login` (constant-time `password_matches` across unknown, wrong-password, unverified, and legacy passwordless accounts) in `applications/temuriset-api/app/identity/service/service.py`.
- [x] T005 Expose `POST /api/v1/auth/password` in `applications/temuriset-api/app/identity/router.py` issuing the standard HttpOnly session cookie, register it in `tests/integration/test_isolation.py`, and regenerate `contracts/openapi.json` and `applications/temuriset-web/src/api/schema.generated.ts`.

## Phase 2: Frontend Sign-In Default Password Flow & Email-Code Alternative

- [x] T006 Extend `startPath` in `applications/temuriset-web/src/features/signIn.ts` with optional `emailCode` (`metode=kode`) and update `applications/temuriset-web/src/app/start/page.tsx` to parse `metode=kode` (or `ubah=1`) while keeping password sign-in as the default at `/start?masuk=1` and `/en/start?masuk=1`.
- [x] T007 Update `applications/temuriset-web/src/views/StartView.tsx` to submit `POST /api/v1/auth/password` on default sign-in, preserve email after failure, keep clean field labels without `(wajib)`/`(required)` with inline red errors, offer a `Masuk dengan kode email` / `Sign in with email code` toggle keeping locale and validated `kembali`, prevent duplicate in-flight submits, and route on success to validated `returnTo` or persona home (`/home` / `/discover`).

## Phase 3: Verification, Tests & Documentation

- [x] T008 Expand `applications/temuriset-api/tests/integration/identity/test_passwords.py` for valid password sign-in, wrong password, legacy email-code-only account, unknown email concurrent rate limiting, and invalid Unicode/secret redaction.
- [x] T009 Update `applications/temuriset-web/tests/auth.test.tsx`, `applications/temuriset-web/tests/pages.test.tsx`, `applications/temuriset-web/e2e/auth.spec.ts`, and `applications/temuriset-web/e2e/routes.ts` for password default sign-in and email-code alternative.
- [x] T010 Run `make check`, `make -C applications/temuriset-web build`, `make e2e`, and `check_traceability.py`, update `specs/066-sign-in/spec.md` status, open PR, and merge after all CI/CD checks turn green.
