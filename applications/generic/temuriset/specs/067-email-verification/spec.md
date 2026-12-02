# 067 · Verify an email code

**Status**: Draft for implementation

**Depends on**: 006, 008, 047, 050, 065, 066

**Covers**: FR01, AC01, AC02, S01, UX-01

**Size**: S

A person who has requested signup verification or email-code sign-in arrives at `/start/kode` or `/en/start/code`. Show the address used, a labelled edit-email control and a single six-digit code field. The address and code stay out of the URL.

The verification screen focuses on the six-digit code, expiry notice and resend or edit-email controls. [Desktop preview](previews/email-verification-desktop.png) · [Phone preview](previews/email-verification-phone.png)

## Success and recovery

Accept keyboard entry, paste and mobile one-time-code autofill, including codes beginning with zero. Show the code’s ten-minute validity. Keep the code label free of a “(wajib)” or “(required)” suffix, and show red inline validation directly beneath the code input when submitted empty or malformed. Keep the visitor on this page for a wrong or expired code, with an actionable explanation and resend as appropriate. Respect the server’s retry interval. An acknowledgement that a new code was sent should disappear if a later attempt fails.

The edit-email control returns to the corresponding entry mode with the original destination and permitted nonsecret fields. A visitor who opens verification without an eligible handoff returns to the localized start page. Successful verification clears the handoff and resumes the validated destination or the correct persona workspace. The signup flow offers a dismissible invitation to complete the profile. A returning user signing in continues directly.

## Acceptance

1. Pasting a valid six-digit code verifies once. An invalid-length value never triggers a verification request. A wrong code keeps the input available for correction.
2. A resend and verification cannot run together. Successful resend clears the old input, rotates the code and reports success. A rate-limited resend reports when to retry without clearing typed content.
3. Changing the email preserves sign-up versus sign-in mode and the safe return. Direct access with missing or malformed state recovers without exposing a previous visitor’s details.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
