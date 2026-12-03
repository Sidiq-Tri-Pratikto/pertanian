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
| `0031` | Index saved items by subject type and creation time. | Use the index to filter saves recorded this calendar month. |
| `0032` | Track permission to show the selected funding on the public catalogue and detail page. | Existing field selections retain their established homepage scope. Owners can opt into publication on additional surfaces. |

Extend the portfolio service and `src/features/portfolio/PublicPageForm.tsx` through the existing owner-authorized, version-checked update. Let owners select one eligible project funding request for the current invention version, supply a credit and institution, and opt into the discussion count. Reuse the existing product-photo selection, alt text and orientation. Recheck eligibility and consent on each public read. [Public invention pages](../051-public-invention-page/spec.md)

## 2. Implement the public reads

Build a shared query in the portfolio repository for the current published version of each enabled public page. Apply archive and moderation checks before ranking, filtering or paginating. Investor-digest membership alone does not grant catalogue visibility. Expose these reads in `app/subscriptions/router.py` with `Cache-Control: no-store`.

| Endpoint | Implementation |
| --- | --- |
| `GET /api/v1/teasers/inventions?selection=monthly` | Read the highest-ranked eligible innovations for the current Jakarta calendar month. Select up to three IDs, then enrich those cards with product details, disclosed funding and the public signals below. |
| `GET /api/v1/teasers/inventions/search?q=…&page=1` | Match a trimmed, literal, case-insensitive substring in the published title or public creator credit. Escape wildcard characters. Limit queries to 160 characters. A blank term browses all eligible pages. Sort by publication time descending, then ID, and return up to 12 results plus `has_more`. Register this static path before the existing UUID route. |

Select the monthly query only when the caller requests `selection=monthly`. Preserve the existing no-parameter listing contract for other callers. Enrich only the visible catalogue page with the public card projection shared by the monthly selection. Include eligible funding, optional TKT, attributable saves, disclosed discussions, published backers and portfolio evidence. Use the existing public photo URL and public detail route.

Compute each signal at its proper scope. Batch relationship reads for the selected cards and keep personal saved state and scores in authenticated responses.

| Signal | Calculation |
| --- | --- |
| Public saves | Count distinct active, verified user accounts with a current attributable save. Exclude demo and unattributed saves. |
| Monthly stars | Obtain a single request time, compute midnight on day one of its month in Asia/Jakarta, and convert both bounds to UTC for the indexed save timestamp. Count eligible current saves in that inclusive interval. Deduplicate each investor account and represented party per innovation and apply the self, managing-organization and demo exclusions. Require a positive count. Order by count descending, current publication time descending and innovation ID ascending, then limit to three. |
| Investors in discussion | For opted-in cards, count distinct investor parties from approved submissions with a live scheduling proposal for a future slot or a confirmed upcoming meeting. Return `0` when withheld or empty so private pitches stay undisclosed while cards present consistent numeric counts. |
| Investors backing this innovation | Count distinct counterparties on effective, jointly confirmed, publicly disclosed equity or funded project agreements linked to that invention. For a funded project, check the accepted funding request, the matching financial offer and a positive disclosed amount. |
| Managing portfolio’s track record | Count each started, uncontested agreement once across the managing party’s innovation-side portfolio. Require independent confirmations by active, verified user accounts and an effective public disclosure. Return a positive count only. Include the manager’s display name only if their profile is published. Use the party ID for attribution. |

Check shared eligibility again after a suspension, withdrawal, new version or restriction of public fields. Keep private pitching activity undisclosed when opted out while presenting consistent numeric `0` values on public cards. [Discovery](../018-discovery-api/plan.md) · [Partnerships](../030-partnerships-api/spec.md) · [Public profiles](../031-public-profiles-api/spec.md)

## 3. Integrate authenticated investor actions

- Add `GET /api/v1/homepage/matches?acting_party_id=…` to the matching service. Verify the signed-in context, investor persona and verified account (allowing labelled demo investor accounts only when `DEMO_MODE=true` for private read-only fit previews, while keeping demo accounts excluded from all public counts and monthly stars). On the homepage, pass the visible monthly IDs as repeated `invention_id` parameters. On the catalogue, pass up to twelve visible IDs. Evaluate both under the same public eligibility, private context and coverage constraints. Preserve the existing no-ID behavior for other callers. Return the conservative overall percentage, mandate title and eight aspect scores and statuses from the same best eligible, relevant, available mandate meeting the existing coverage threshold. Leave unsupported estimates absent. [Matching and score breakdown](../057-match-breakdown/spec.md)
- Extend `GET /api/v1/saved-items` with optional repeated invention IDs and an expected acting party. Request saved state for exactly the cards on the rendered page. Skip private lookups when the monthly selection is empty. Preserve the existing unfiltered call. Mark the saved-state and match responses `private, no-store`. The guest path requests only public data.
- Use the existing saved-item PUT and DELETE operations for the icon toggle. Refresh the authoritative saved state and count after success. Keep the action retryable after a failed read or write. For a guest or expired session, pass the localized homepage and `#inovasi-{id}` anchor through the existing sign-in return flow. Completing sign-in as an investor returns to the card. A separate bookmark action creates the save.

## 4. Build the homepage and integrate the catalogue

1. Update the root server route and locale mapping for `/`, `/en`, `/cari` and `/en/search`. Load the session, render the guest or investor view, and keep the existing inventor redirect. Isolate optional investor reads so an unavailable score or saved-state service leaves the public cards usable.
2. Render a prominent localized catalogue link below the headline and keep the native GET search form on the catalogue route. Use one section heading, “Stars of the month”, in both locales. Render the ranked response in one list with the established teal and slate tokens, shared cards and localized public detail actions. [Visual system](../047-visual-system/plan.md) · [Language routing](../050-bilingual-foundation/spec.md)
3. Add scoped homepage card views. Bind the approved front-face order to the public projection, format currency and recurring basis with the locale, and clamp summaries at three lines. Place the 44 px bookmark at the left of the footer and the labeled detail link at the right. Render the portfolio total as a static byline label with a sibling hover/focus/tap info tooltip. Build one shared 16:9 cover with the existing sector and TKT overlays. Render the owner-supplied alt text with a loaded photo. For a missing URL or image-load error, render local generic artwork in the existing palette, mark it decorative, and show a localized illustration label. Keep fallback state scoped to the current photo so a replacement can load. Handle this in the web client using the existing optional photo field. Below funding, use a three-column definition list for saves, investor discussions and backers. Keep icons, count baselines and short labels aligned, display `0` consistently (never em dashes), show an info icon cue on the investor `Pendukung / Backers` cell, and open an accessible tooltip on hover, focus or tap over each metric cell.
4. Render a soft teal rounded card-flip strip directly above the footer actions for every evaluable investor card, pairing a circular SVG percentage gauge (one overall score per front face), the localized heading and qualitative tier (*Sangat sesuai* ≥ 70%, *Cukup sesuai* 50–69%, *Kurang sesuai* < 50%), and a white pill `↻ Detail` flip indicator on the right (keeping an accessible name containing both the flip action and score). Flip only the selected card to show its eight aspects with existing matching labels and statuses. Make the hidden face inert, move focus to the reverse heading, and restore focus to the trigger on return or Escape. Honor reduced motion. When a signed-in investor has no computed fit yet on the visible cards, show a concise notice with a direct link to `/opportunities` so they can set up or activate a mandate.
5. Preserve the section heading for short lists, empty months and loading errors. Show all available ranked cards when fewer than three qualify. Keep the catalogue link available independently of the monthly read. Localize the supporting copy and preserve the language of owner-authored content.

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
- Use fixtures with zero, one, two and four qualifying innovations. Check ties, outdated or future saves, duplicate accounts and parties, an older publication, and legacy saves with missing attribution. Freeze the clock around midnight on a Jakarta month boundary and repeat across a year boundary. Verify that withdrawing a page or removing its last qualifying save refreshes the results. From the homepage open the public catalogue and search for a product outside the top three. Confirm guests receive only public fields.
- Use portfolios with shared free-text credits, multiple products and a mix of confirmed, pending, disputed and withheld relationships. Check product backers separately from portfolio partnership counts, including an opted-out manager name. Compare a card on the homepage with the same result in the catalogue. Check consistent numeric zero counts (never em dashes), opted-out discussion privacy, and hover, focus and tap tooltips on investor and activity icons. Test an original photo, an absent photo and a failed image request. Assert the cover ratio, alternative text, fallback label and TKT interaction, then supply a working replacement photo and verify it appears. A photo failure must leave navigation and monthly ranking intact. Exercise multiple investor mandates to verify the overall percentage and aspect scores come from the same one.
- Verify both languages with a guest and an investor. Complete bookmark sign-in and return, toggle and reload the bookmark, open a public result and use keyboard-only card flip and return. Check reduced motion, 320 px with 200% text, a typical phone width and a three-card desktop layout. Capture separate desktop and phone previews using clearly labeled fictional products and accounts.
- Apply the additive migrations in staging, deploy the API, then the web client. Smoke-test the new endpoints and fresh guest and investor sessions before promoting the same release sequence. If the UI needs rollback, restore the previous web release first and retain the additive schema and existing user saves. Schedule UMS catalogue import separately at VPS migration. [Deployment runbook](../../../../../deployment/temuriset/RUNBOOK.md)
