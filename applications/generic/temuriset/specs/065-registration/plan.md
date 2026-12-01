# Implementation plan · Registration

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Use the registration mode of the shared entry view. Render name and email with persistent labels, a new-password input and a two-option persona group. Apply the service’s 12–128 character password policy and matching error messages in both locales. Keep private fields out of addresses and analytics.
2. Extend `POST /api/v1/auth/code` for signup to accept the password and basic profile. Normalize email at the service boundary, retain its unique constraint and allow duplicate display names. Store a salted password verifier for the pending signup and bind that signup to the initiating browser. Use a migration compatible with existing email-code-only accounts.
3. Open the code page after the service accepts the request. Store only the nonsecret handoff fields needed for verification, correction and the validated return in this tab. Keep the plaintext password and code out of persistent browser storage and logs. Apply the verifier, create the session and offer the optional settings prompt only after successful signup verification.
4. Reuse the personal party and persona landing behavior for accounts without a return destination. Profile completion can be dismissed and must leave the current task available.

## Evidence

Test both personas, duplicate names, case-normalized duplicate email, password boundaries, an existing account’s credentials remaining intact and fresh versus explicit correction flows. In a browser, complete each persona with the keyboard, verify email and dismiss the profile prompt without filling additional fields.
