# Tasks: 067 · Verify an email code

**Input**: [spec.md](spec.md), [plan.md](plan.md)
**Branch**: `067-email-verification`
**Prerequisites**: Specs `065-registration` and `066-sign-in` merged.

## Phase 1: Handoff Validation & Entry Shell Verification View

- [x] T001 Harden `parsePending` in `applications/temuriset-web/src/features/signIn.ts` to validate email format, purpose, string metadata types, and `safeReturn(pending.returnTo)` before exposing pending tab state.
- [x] T002 Revamp `applications/temuriset-web/src/views/CodeView.tsx` on `EntryShell` (`step="code"`), showing recipient email with a labelled edit-email pencil control returning to `startPath(pending.purpose, pending.returnTo, true)`, a single 6-digit string input (`maxLength={6}`, `inputMode="numeric"`, `autoComplete="one-time-code"`, leading zeroes preserved, clean label without `(wajib)`/`(required)`), inline red validation errors, and a `verified` ref guard preventing post-verification redirect races.
- [x] T003 Enforce mutual exclusion between verification and resend (`busy: 'verify' | 'resend' | null`), send `resend: true` on `POST /api/v1/auth/code`, clear typed code on successful resend, clear stale resend success banners on any later failure, and respect API `retry_after_seconds`.

## Phase 2: Tests, E2E & Release Verification

- [x] T004 Expand `applications/temuriset-web/tests/auth.test.tsx` covering sign-in email correction link, leading-zero OTP (`001234`) returning to catalogue anchor, mutual exclusion on repeated resend clicks, clearing stale success on rate-limited resend, and malformed handoff rejection.
- [x] T005 Update `applications/temuriset-web/e2e/auth.spec.ts` to assert exact email display in the revamped `CodeView`.
- [x] T006 Run `make -C applications/temuriset-web check`, `make -C applications/temuriset-web build`, `make e2e`, and `check_traceability.py`, update `specs/067-email-verification/spec.md` status, open PR, and merge after all CI/CD checks turn green.
