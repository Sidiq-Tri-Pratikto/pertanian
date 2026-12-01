# Implementation plan — Public innovation homepage

**Feature 061** · **Design baseline** `main` at `123e9ce` · **Status** Proposed

The current root route redirects guests to sign-up and signed-in users to their persona workspace. Build the new guest and investor landing page on the existing public invention, discovery and matching services. Keep the established inventor workspace as the signed-in inventor’s destination. [Feature specification](spec.md) · [Current root route](../../applications/temuriset-web/src/app/page.tsx) · [Architecture](../../docs/roadmap/architecture.md)

## 1. Add attributable saves and owner-controlled fields

Extend the PostgreSQL schema from Alembic revision `0027`. Keep the schema changes additive so the existing application can serve traffic during the rollout.

| Revision | Storage change | Existing records |
| --- | --- | --- |
| `0028` | Add nullable `saved_items.saved_by_account_id`, a foreign key with `ON DELETE SET NULL`, and an index on subject and account. Record the authenticated account on new invention saves. | Backfill personal-party invention saves from their owning account. Leave historical organization saves available in the team’s list with unknown attribution. |
| `0029` | Add a nullable `funding_budget_id` reference to the public-page settings. | Existing owners start with funding undisclosed. |
| `0030` | Add optional creator and institution credit fields plus `show_pitching_activity` with a default of false. | Existing owners start with credit and discussion activity undisclosed. |
| `0031` | Index saved items by subject type and creation time. | Use the index for the rolling trend window. |
| `0032` | Track permission to show the selected funding on the public catalogue and detail page. | Existing field selections retain their established homepage scope. Owners can opt into publication on additional surfaces. |

Extend the portfolio service and `src/features/portfolio/PublicPageForm.tsx` through the existing owner-authorized, version-checked update. Let owners select one eligible project funding request for the current invention version, supply a credit and institution, and opt into the discussion count. Reuse the existing product-photo selection, alt text and orientation. Recheck eligibility and consent on each public read. [Public invention pages](../051-public-invention-page/spec.md)

## 2. Implement the public reads

Build a shared query in the portfolio repository for the current published version of each enabled public page. Apply archive and moderation checks before ranking, filtering or paginating. Investor-digest membership alone does not grant catalogue visibility. Expose these reads in `app/subscriptions/router.py` with `Cache-Control: no-store`.

| Endpoint | Implementation |
| --- | --- |
| `GET /api/v1/teasers/inventions` | Return at most three public cards. Use a bounded selection, then enrich those cards with product details, disclosed funding and the public signals below. |
| `GET /api/v1/teasers/inventions/search?q=…&page=1` | Match a trimmed, literal, case-insensitive substring in the published title or public creator credit. Escape wildcard characters. Limit queries to 160 characters. A blank term browses all eligible pages. Sort by publication time descending, then ID, and return up to 12 results plus `has_more`. Register this static path before the existing UUID route. |

Enrich only the visible catalogue page with the public card projection shared by homepage highlights. Include eligible funding, optional TKT, attributable saves, disclosed discussions, published backers and portfolio evidence. Use the existing public photo URL and public detail route.

Compute each signal at its proper scope. Batch relationship reads for the selected cards and keep personal saved state and scores in authenticated responses.

| Signal | Calculation |
| --- | --- |
| Public saves | Count distinct active, verified user accounts with a current attributable save. Exclude demo and unattributed saves. |
| Trending | Count eligible independent partner saves in the last 14 days. Count each person once and each represented party once per invention. Exclude the owner, members of the managing organization and demo accounts. At five or more, rank by qualifying partner count, then publication time and ID. Fill remaining places by recency. |
| Investors in discussion | For opted-in cards, count distinct investor parties from approved submissions with a live scheduling proposal for a future slot or a confirmed upcoming meeting. Return null when withheld and zero when disclosed and empty. |
| Investors backing this innovation | Count distinct counterparties on effective, jointly confirmed, publicly disclosed equity or funded project agreements linked to that invention. For a funded project, check the accepted funding request, the matching financial offer and a positive disclosed amount. |
| Managing portfolio’s track record | Count each started, uncontested agreement once across the managing party’s innovation-side portfolio. Require independent confirmations by active, verified user accounts and an effective public disclosure. Return a positive count only. Include the manager’s display name only if their profile is published. Use the party ID for attribution. |

Check shared eligibility again after a suspension, withdrawal, new version or restriction of public fields. Preserve the distinction between no portfolio evidence, zero publicly recorded backers and a withheld discussion count. [Discovery](../018-discovery-api/plan.md) · [Partnerships](../030-partnerships-api/spec.md) · [Public profiles](../031-public-profiles-api/spec.md)

## 3. Integrate authenticated investor actions

- Add `GET /api/v1/homepage/matches?acting_party_id=…` to the matching service. Verify the signed-in context, investor persona and verified, non-demo account. For homepage reads, evaluate the current highlights. The catalogue can supply up to twelve visible IDs, evaluated under the same public eligibility, private context and coverage constraints. Return the conservative overall percentage, mandate title and eight aspect scores and statuses from the same best eligible, relevant, available mandate meeting the existing coverage threshold. Leave unsupported estimates absent. [Matching and score breakdown](../057-match-breakdown/spec.md)
- Extend `GET /api/v1/saved-items` with optional repeated invention IDs and an expected acting party. Preserve the existing unfiltered call. Mark the saved-state and match responses `private, no-store`. The guest path requests only public data.
- Use the existing saved-item PUT and DELETE operations for the icon toggle. Refresh the authoritative saved state and count after success. Keep the action retryable after a failed read or write. For a guest or expired session, pass the localized homepage and `#inovasi-{id}` anchor through the existing sign-in return flow. Completing sign-in as an investor returns to the card. A separate bookmark action creates the save.

## 4. Build the homepage and integrate the catalogue

1. Update the root server route and locale mapping for `/`, `/en`, `/cari` and `/en/search`. Load the session, render the guest or investor view, and keep the existing inventor redirect. Isolate optional investor reads so an unavailable score or saved-state service leaves the public cards usable.
2. Compose the headline, native GET search form, submission link and up to three cards using existing teal and slate tokens, fonts and controls. Keep the section headings conditional on the actual trend signal. Reuse the search form on the results page, preserve query and page in shareable URLs and locale switches, and link each item to its localized public detail. [Visual system](../047-visual-system/plan.md) · [Language routing](../050-bilingual-foundation/spec.md)
3. Add scoped homepage card views. Bind the approved front-face order to the public projection, format currency and recurring basis with the locale, and clamp summaries at three lines. Place the 44 px bookmark at the left of the footer and the labeled detail link at the right. Render the portfolio total as a static byline label. Move optional TKT into a single keyboard-accessible badge at the upper right of the cover or compact header. Below funding, use a three-column definition list for saves, investor discussions and backers. Keep icons, count baselines and short labels aligned, and announce withheld, zero and positive values distinctly.
4. Flip only the selected, evaluable investor card. Use existing matching labels and statuses for its eight aspects. Make the hidden face inert, move focus to the reverse heading, and restore focus to the trigger on return or Escape. Honor reduced motion.
5. Provide distinct loading, empty and service-error states for highlights and search. Keep the query editable on failure. Add the interface copy to both language catalogs and preserve the published content’s language and photo description.

See the [catalogue implementation plan](../062-public-catalogue/plan.md) for pagination, query history and the full browsing route.

## 5. Verify and release

Run the following commands from `applications/generic/temuriset` on the future implementation branch after installing the project dependencies. The browser suite uses PostgreSQL and Chromium.

```sh
make -C applications/temuriset-api openapi
make -C applications/temuriset-web generate-api
make check
make e2e
```

- Register new routes in the API isolation tests and the web browser route list. Check the generated OpenAPI and TypeScript changes together.
- Exercise the threshold with four and five qualifying partners, duplicate accounts or parties, stale saves and legacy personal and team saves. Search by title and creator beyond the three homepage cards. Verify immediate removal after withdrawal and that guests never receive investor scores or identities.
- Use portfolios with shared free-text credits, multiple products and a mix of confirmed, pending, disputed and withheld relationships. Check product backers separately from portfolio partnership counts, including an opted-out manager name. Compare a card on the homepage with the same result in the catalogue. Check known zero, omitted counts, the single dash key, and opening the optional TKT explanation on a cover with and without a photo. Exercise multiple investor mandates to verify the overall percentage and aspect scores come from the same one.
- Verify both languages with a guest and an investor. Complete bookmark sign-in and return, toggle and reload the bookmark, open a public result and use keyboard-only card flip and return. Check reduced motion, 320 px with 200% text, a typical phone width and a three-card desktop layout. Capture separate desktop and phone previews using clearly labeled fictional products and accounts.
- Apply the additive migrations in staging, deploy the API, then the web client. Smoke-test the new endpoints and fresh guest and investor sessions before promoting the same release sequence. If the UI needs rollback, restore the previous web release first and retain the additive schema and existing user saves. Schedule UMS catalogue import separately at VPS migration. [Deployment runbook](../../../../../deployment/temuriset/RUNBOOK.md)
