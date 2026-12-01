# Implementation plan · Email subscription by interest

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Rework the existing subscription view around a short introduction, the sample weekly email, topic selection and a single submission action. Keep the public header, focus treatment and spacing consistent with the catalogue. Reuse the existing topic vocabulary and localize examples and validation.
2. Share the accessible email-example viewer with innovation detail. Give this page the digest variant in its current locale, using the same structure as the subscriber email template. Supply a text description and restore focus to the sample trigger on close. A visitor can open it with the email field empty.
3. Reuse `POST /api/v1/subscriptions` with email, locale and topic selections. Preserve input on malformed email, missing topic, rate limit or service failure. Acknowledge acceptance separately from confirmed delivery. Keep the existing token endpoints for confirmation, management, preference changes and unsubscribe.
4. Preserve double opt-in, suppression after unsubscribe, localized HTML and its plain-text alternative. Subscription updates must respect each inventor’s choice to appear in investor email.

## Evidence

Use subscription component and service tests for keyboard topic choice, missing inputs, retained selections, equivalent acknowledgements, locale, confirmation and repeated unsubscribe. Verify the rendered sample and recovery feedback at desktop and phone sizes. Compare the sample with the actual weekly email template and ensure a sample click generates no subscription or outgoing mail.
