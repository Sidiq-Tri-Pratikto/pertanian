# Implementation plan · Sign-in with a password or email code

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Have the localized start route parse sign-in mode, method and validated local return. Reuse the entry shell, a current-password field with autofill, a labelled email field, error summary and link to the code method. Give the code view an explicit route so refresh, language switching and Back preserve the selected method.
2. Add `POST /api/v1/auth/password` to the identity service and generated web contract. Normalize email, perform bounded password-hash verification, and use the existing session service. Apply throttling and equivalent credential failure handling across eligible, missing and legacy accounts. Passwords must stay out of logs and response bodies.
3. For email-code sign-in, use `POST /api/v1/auth/code` with the sign-in purpose. Keep the existing code flow available to passwordless accounts. Carry permitted return data through the verification handoff and use the same destination selection on either successful method.
4. Make retries explicit during network or validation failures. Disable duplicate in-flight submissions and allow method changes from a failed attempt. Preserve access to labelled demo accounts only on deployments where the existing demo capability is enabled.

## Evidence

Test valid password, invalid password, legacy email-code account, unknown email, unverified account and rate limiting. Test a local catalogue return with encoded query plus fragment, an unsafe return and each persona default. In both languages, verify keyboard submission, password-manager field semantics, code-method selection and retained form context after failure.
