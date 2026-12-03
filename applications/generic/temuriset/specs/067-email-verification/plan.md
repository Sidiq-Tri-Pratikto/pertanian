# Implementation plan · Verify an email code

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Read the pending request from the current tab only after hydration. Validate the shape of the handoff and its local destination. Route a missing or unusable handoff to localized start. Render the shared step indicator, email edit action and one labelled input with numeric input mode and one-time-code autocomplete.
2. Submit the six-character string to `POST /api/v1/auth/verify`. Keep leading zeroes. Show localized invalid-format, wrong-code and expired-code states, including remaining attempts when supplied by the API. Focus the error summary and associate field feedback with the input.
3. Resend via `POST /api/v1/auth/code` with the existing purpose and resend flag. Keep credentials out of the resend body. Disable competing submissions, clear stale success on a new failure and use the server’s retry interval. Reissue signup codes only for the corresponding pending enrollment.
4. On success, consume the code once, clear pending client state and use the shared authenticated destination. Only an explicit edit link with matching mode and return may restore nonsecret fields. The corrected address starts its own request.

## Evidence

Test signup and sign-in code flows, consumed and expired codes, exhausted attempts, throttle feedback, duplicate requests, correction and malformed tab state. Verify both locale routes and a catalogue bookmark return. At phone and desktop widths, paste a leading-zero code, use the edit and resend actions by keyboard and confirm error announcements and focus order.
