# 066 · Sign-in with a password or email code

**Status**: Draft for implementation

**Depends on**: 006, 008, 047, 050, 065

**Covers**: FR01, S01

**Size**: M

Returning users choose “Masuk” / “Sign in” from the public navigation or a gated action. The default sign-in routes are `/start?masuk=1` and `/en/start?masuk=1`. Present email and password, one primary action and a visible alternative to request an email code.

The sign-in screen offers password entry alongside an email-code alternative and registration link. [Desktop preview](previews/sign-in-desktop.png) · [Phone preview](previews/sign-in-phone.png)

## Credentials and destination

Password sign-in is available to an active, verified account with a password. Keep field labels clean without “(wajib)” or “(required)” suffixes, and render red inline validation messages directly beneath each missing or invalid field on submit. Use one credential-error message for an unknown address, a wrong password, an unverified account or an account using email codes only. Preserve the email after failure. Surface rate limiting and temporary service errors with a recovery action.

Choosing email code opens the sign-in route with `metode=kode`. This mode only asks for the email. A visitor who requests a code continues to the separate verification page. Both methods offer registration to someone who needs an account.

## Acceptance

1. A verified investor entering a correct password completes sign-in directly. An existing email-code-only user can still sign in through the email-code route without setting a password.
2. Starting from a catalogue bookmark returns the user to the same language, query, page and card after either method. It does not silently execute the original save. With no valid return, inventors land at `/home` and investors at `/discover`.
3. Invalid credentials produce the same visible failure across account states. An external return URL is discarded. Switching methods keeps the language and a valid destination without putting an email or credential in the URL.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
