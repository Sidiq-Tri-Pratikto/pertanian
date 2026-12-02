# Implementation plan · Public innovation catalogue

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Render the public GET search form on the localized catalogue routes. From the homepage, point the primary catalogue link to the same-language first page with an empty query. Normalize `q` and positive `page` in a shared route helper. Include only those parameters in detail links. Use the localized catalogue URL and card anchor as the validated sign-in return.
2. Implement `GET /api/v1/teasers/inventions/search` against current, public-page-enabled publications permitted by moderation. Apply the full public visibility filter and search title and consented credit before pagination. Every eligible publication remains searchable regardless of its monthly score. Order by published timestamp descending, then ID ascending, fetch 12 plus one for the next-page link and batch the projected public activity by the resulting IDs. Reuse the existing relationship and save definitions.
3. Share the homepage card and its actions. Restrict catalogue funding to the current eligible request with owner consent for public pages. For an eligible investor only, batch saved state and available match projections for the displayed IDs and active party. Keep missing scores unknown. Route repeated save and remove requests through the existing idempotent bookmark operations.
4. Use the shared 16:9 cover for the owner’s image and its labelled illustration fallback. The local decorative artwork and image-error handling live in the card. Catalogue filtering and API data stay independent of photo availability. Render three equal metric cells with localized labels, consistent numeric `0` values (no em dashes), a subtle info icon on the investor metric and portfolio track record, and accessible hover/focus/tap tooltips. Use a three-column gallery on a wide desktop and a single readable column on a narrow phone. Support missing photos, keyboard bookmarks, match face/back focus, Escape and TKT explanations at 320 px and 200% text.

## Evidence

Extend public-search API coverage for a fourth record outside the monthly top three, public releases with zero qualifying saves, page two, consent withdrawal, literal punctuation, revoked funding and aggregate boundaries. Exercise both locales in page tests, including empty and failed responses, anchors, real match availability and a failing private overlay. In a browser, load the catalogue with an original photo, a missing photo and a failed image request. Verify the fallback label, decorative semantics and working sector/TKT overlays in both locales. Capture desktop and phone views with more items than the homepage.
