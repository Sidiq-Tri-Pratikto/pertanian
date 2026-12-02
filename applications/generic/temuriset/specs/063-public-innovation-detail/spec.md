# 063 · Public and signed-in investor innovation detail

**Status**: Draft for implementation

**Depends on**: 010, 046, 050, 051, 052, 053, 056, 057, 060, 062

**Covers**: FR04, FR05, FR11, FR18, FR25, FR26, AC12, AC74, AC76, AC87

**Size**: M

Someone opening `/temuan/{id}` or `/en/inventions/{id}` sees information matched to their session. Signed-out guests see the public teaser, innovator track record, and single-innovation email follow controls. Signed-in investors automatically receive a deeper due-diligence view combining the public showcase with mandate fit, detailed problem/solution/user fields, full technology-readiness progress, current versus planned measured facts with provenance, people and rights claims, and interactive bookmarking. The same signed-in investor experience serves `/inventions/{id}` for non-owner investors.

- **Guest view**: [Desktop preview](previews/innovation-detail-desktop.png) · [Phone preview](previews/innovation-detail-phone.png) · [Sample email desktop](previews/follow-email-sample-desktop.png) · [Sample email phone](previews/follow-email-sample-phone.png)
- **Signed-in investor view**: [Desktop preview](previews/investor-detail-desktop.png) · [Phone preview](previews/investor-detail-phone.png)

## Public story and innovator credit

Lead with the innovation title, sector/stage badge, summary, and real product photo when supplied. Display the innovator credit card with credited maker or portfolio manager name, institution when available, the managing portfolio’s confirmed partnership track record (e.g., “2 kerja sama di portofolio” with a hover/focus/tap info tooltip), and a prominent **View innovator profile** / **Lihat profil inovator** action button linking directly to the innovator’s public profile (`/profiles/{partyId}`) with a return link back to the innovation.

Show published funding sought (keeping scope, currency, basis, and period together), publication date, optional TKT badge, and consistent activity counters (**Saved**, **In talks**, **Backers** with hover/focus/tap tooltips; `0` when zero or undisclosed). Mark owner-authored text when its language differs from the interface. A visitor arriving from search can return to the same query and page.

On a public-page-enabled innovation, show “Perkembangan inovasi” / “Innovation updates” with up to three published updates, newest first. Guests see compact excerpts; signed-in investors read the full update text.

## Guest following vs signed-in investor due diligence

- **Signed-out guest**: Can open a labelled screenshot of a sample **single-innovation update** email before entering an address, submit an email to follow this innovation only (omitting “(wajib)” / “(required)” label suffixes and showing red inline validation directly below empty/invalid inputs), and view an investor-account panel explaining what signing in unlocks.
- **Signed-in investor**: Sees an explicit **Signed-in investor view** / **Tampilan investor masuk** badge, investor workspace navigation, interactive **Save innovation** / **Remove from saved** button, and pitch invitation status. Replaces the guest sign-up panel with:
  - **Fit with your mandates**: active mandate scores, coverage, and full eight-dimension per-aspect breakdowns (or a prompt to create an investment mandate).
  - **In-depth product brief**: problem addressed, current solution, target users, and development stage.
  - **Technology readiness (TKT) & field testing**: full nine-step progress bar, owner note, evidence status, and field-test summary.
  - **Measured facts**: current and planned facts clearly labelled with provenance.
  - **People, stewards & rights claims**: credited creators, stewards, and rights claims with scope, status, source, and an explicit note that claims are not ownership certificates.
  - **Documents & pitching access**: clear explanation that private evidence documents are shared per pitch only with the recipient’s grant, plus links to the pitch and discovery workspaces.

## Acceptance

1. Given an unauthenticated visitor on `/temuan/{id}`, the page shows the public summary, portfolio partnership track record with info tooltip, **Lihat profil inovator** link, up to three newest public updates, the investor-account CTA, and the single-innovation follow form without exposing deeper authenticated-only fields or private documents.
2. Given a signed-in verified investor opening `/temuan/{id}` or `/inventions/{id}` for another party’s innovation, the page automatically renders the richer investor view with mandate fit breakdown, problem/solution/users, full TKT bar, current and planned facts with provenance, claims, interactive save toggle, portfolio partnership track record, and **Lihat profil inovator** link, while omitting the guest sign-up box.
3. Clicking **Lihat profil inovator** opens `/profiles/{partyId}` with a validated return link back to the innovation. An unavailable link returns a localized 404. Investor-news-only teasers without a public page keep `managing_party_id`, track record, and activity counts withheld.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
