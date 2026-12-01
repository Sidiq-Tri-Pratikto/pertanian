# Implementation plan · Public innovation detail

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Read the existing teaser through `GET /api/v1/teasers/inventions/{id}`. Keep separate permissions for a public page and investor-news-only access. Normalize prior catalogue query/page for the public back link. Give the investor access links a validated return to the signed-in invention workspace for that ID.
2. Extend the teaser with a bounded projection of the last three currently published public updates. Order by publication time with a stable tie-breaker. Apply scope before the limit. Produce a compact sentence when it adds to the title. Use existing image and funding projections so revoking consent takes effect on subsequent reads.
3. Compose the product story, recent updates, investor access and single-innovation follow controls in local reading order. Reuse the current follow/confirmation flow and its rate limits. Provide a localized image of the sample follow email, descriptive alternative text and a keyboard-operable dialog with focus restoration. Keep this sample available before email submission.
4. Route investor actions through existing sign-up and sign-in entry points with a validated local return. Use existing recipient- and version-scoped grants on document reads, including revocation. The teaser requires no new file-publication route.

## Evidence

Add integration cases for zero, one and four published updates, a competing draft, a withdrawn update and an investor-news-only record. Test unavailable pages and absence of private file metadata in both locales. On desktop and phone, capture the detail story and opened sample, verify Escape and touch close, and follow the catalogue back link and the authenticated workspace action separately.
