# 061 · Public homepage and innovation search

**Status** Draft for implementation · **Languages** Indonesian and English

**Depends on**: 006, 018, 019, 030, 031, 047, 050, 051, 056, 057

**Covers**: FR10, FR11, FR18, FR19, FR25, AC28, AC30, AC52, AC53, AC56, AC57, AC76, AC77

## Purpose

Help a visitor find an innovation, understand what it does and what support it needs, and open its public page before creating an account. Independent makers, teams, businesses, communities and researchers can submit an early idea. Institutional affiliation and a Technology Readiness Level (TKT) assessment are optional.

This feature defines homepage search, highlights and the shared innovation card. The [public catalogue specification](../062-public-catalogue/spec.md) covers browsing and filtering the full list. The [innovation detail](../063-public-innovation-detail/spec.md) and [registration](../065-registration/spec.md) specifications cover the next step after a visitor opens a product or decides to join. [Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)

## Entry points and layout

| Visitor | Homepage experience |
| --- | --- |
| Guest | Show the public homepage at `/` and `/en`. The header offers language switching and sign-in. The maker prompt links to the existing registration journey and then to the innovation workspace. |
| Signed-in investor or partner | Keep public search and the highlights. The catalogue link opens the same public catalogue for every visitor. The workspace link opens investor discovery. Offer bookmarking in the active party and private match information when the investor qualifies. |
| Signed-in inventor | Opening the homepage leads to the existing inventor workspace. A shared public search or product URL remains directly readable. |

Use the existing TemuRiset teal and slate palette, logo, typography and focus styles. On desktop, place the heading and search together on the left, with a compact maker prompt and submission action on the right. On phones, place search directly after the heading, followed by the secondary action. In investor mode, the secondary area introduces fit and links to the highlights. Keep the email subscription link in the footer.

| Interface copy | Indonesian | English |
| --- | --- | --- |
| Homepage heading | Temukan inovasi yang ingin Anda dukung | Find an innovation you want to support |
| Search prompt | Cari inovasi atau nama pembuat | Search innovations or creators |
| Search action | Cari | Search |
| Maker action | Ajukan inovasi | Submit an innovation |
| Eligible trend / additional picks / fallback | Sedang ramai / Jelajahi juga / Sorotan inovasi | Trending now / More to explore / Innovation spotlight |
| Public detail / investor fit | Lihat inovasi / Lihat kecocokan | View innovation / View match |

## Public search and highlights

- **FR-01 · Search.** Pressing Enter or the search button opens `/cari` or `/en/search`. Search the full eligible catalogue by a case-insensitive, literal substring of the current published title or publicly credited creator name. Trim the query, support team credits and accented names, and preserve punctuation. An empty query browses the catalogue. A guest choosing “View the catalogue” opens this public list.
- **FR-02 · Results.** Show up to 12 entries per page, newest publication first with an ID tie-breaker. Keep the query and page in the URL through navigation, refresh, sharing and language switching. A new search starts at page one. Render the shared innovation card on every result, including items outside the homepage highlights. Give a total only when the result set fits on one page.
- **FR-03 · Visibility.** Both discovery surfaces require a current published version, owner-enabled public page and eligibility under moderation. Exclude drafts, archived or suspended innovations and pages shared only through investor alerts. Re-evaluate publication and disclosure on each read. A withdrawn credit disappears from the result card and from name matching on the next read.
- **FR-04 · Highlights.** Show at most three innovations. A trend requires current saves within the last 14 days from at least five distinct independent, active, email-verified partners. Count each saver and represented party at most once. Exclude demo accounts, self-saves and members of the managing organization. Rank qualifying entries by recent independent partner count, then publication date and ID.
- **FR-05 · Grouping.** Put qualifying entries under “Trending now”. Fill remaining places by recency under “More to explore”. When none qualifies, use “Innovation spotlight”. Render only populated groups. Use a three-card row when space permits and stack groups on phones.

## Homepage card

| Reading order | Content and interaction |
| --- | --- |
| 1. Product | Use the owner-selected product photo with its supplied alternative text. The cover carries the sector on the left and an optional, compact TKT badge on the right. Tapping the badge or using the keyboard reveals the inventor-declared readiness level and its meaning. With no photo, the same badges sit in a compact header. A card without a photo uses a compact heading area. Show the title followed by a benefit-oriented summary capped at three visible lines. |
| 2. People | Show the published creator or team name directly, then the institution if supplied. Each is optional. The visible name needs no “By” prefix. The portfolio track record appears here when eligible. |
| 3. Funding | Use an accent strip for “Funding needed”. Display the owner-disclosed amount or range, currency and recurring basis directly on the card. A current published version must have a deliberately selected, eligible project funding request. Show “Not disclosed” when this condition fails. |
| 4. Public activity | Use one horizontal strip with three equal cells. Each shows an icon and count above a one-word label. The bookmark is **Disimpan / Saved**, the chat bubble is **Diskusi / In talks**, and the handshake is **Pendukung / Backers**. Keep all three in place on narrow screens. A known zero reads **0**. Withheld or unavailable counts use **—** with a single explanatory line for the list. Provide a specific accessible description for each value. The metrics are informational. The bookmark action stays in the footer. |
| 5. Private fit | An eligible investor sees a “View match” action with one overall percentage. Activating it reveals the reverse face of this card. |
| 6. Footer actions | Put a square bookmark icon on the left and the labeled teal “View innovation” action on the right. The title, image and detail action lead to the current public product page. Other card controls keep their own actions. |

### Compare the card layouts

The local preview uses **A**. Its labels stay with the numbers when a visitor scrolls. **B** moves those labels into one legend above the gallery. Both variants use the same data and palette. The screenshots show a fictional product with six verified saves, three investors in discussions and two backers.

| Variant | Desktop | Phone |
| --- | --- | --- |
| A · Label each metric on the card | [Desktop card](previews/labelled-desktop.png) | [Phone card](previews/labelled-phone.png) |
| B · Use one legend for the gallery | [Desktop card and legend](previews/icon-only-desktop.png) | [Phone card and legend](previews/icon-only-phone.png) |

### What the public signals mean

| Signal | Counting and disclosure rule |
| --- | --- |
| **FR-06 · Saved by people** | Count distinct active, verified accounts with a current save across personal and organization contexts. Exclude demo and unattributed saves. This all-time current count can differ from recent independent partner activity. Saver identities stay private. |
| **FR-07 · In talks** | When the owner enables it, count distinct investors with an approved pitch for this innovation and a live scheduling proposal or confirmed upcoming meeting. An investor with multiple qualifying slots counts once. Show 0 for a disclosed zero and a dash for a withheld count. |
| **FR-08 · Backers** | Count distinct investors already supporting this innovation through a started, jointly confirmed, publicly disclosable equity agreement or qualifying funded project. A project needs evidence of funding on both sides and a positive disclosed amount. Count each investor once and show an explicit zero when no public backer qualifies. |
| **FR-09 · Portfolio partnerships** | Count each started project, license or equity agreement once for the actual managing party on the innovation side when independent signers on both sides confirmed the same version and its effective public disclosure. Honor disputes and restrictions. A shared display name, popularity or number of saves supplies no evidence. |

Show a positive portfolio count as a static handshake and label, for example “2 kerja sama di portofolio” / “2 portfolio partnerships”. The wording identifies the scope without adding a disclosure or another click. An empty count has no label. Several products can credit different creators while sharing the same manager and partnership count. This distinction also keeps the product's backer total meaningful.

### Bookmark and investor match

- **FR-10 · Bookmark.** A guest selecting the bookmark enters localized sign-in. Signing in as an investor returns them to the original card. Authenticated investors must deliberately toggle the bookmark to create or remove a save. Use an outlined icon for unsaved and a filled icon for saved, with a product-specific accessible name, tooltip and pressed state. Refresh both the private state and public count after a successful write. Expired sessions return through sign-in. A failed save shows retry feedback. An unknown saved state offers a reload.
- **FR-11 · Match eligibility.** Use the active party of a verified investor with a non-demo account and the existing matching engine. Select the best eligible, relevant and available mandate that meets the engine's coverage threshold. Show its conservative overall percentage. Guests receive only public fields. If an investor has no estimate, the card remains usable and the homepage can explain why a fit is unavailable.
- **FR-12 · Reverse face.** Show the innovation title, overall fit, mandate title when available, and the eight aspects from the same evaluation. Use the matching screen’s labels and order — Field, Topic and product detail, Stage and TKT, Funding, Form of partnership, Required items, Evidence, Investor availability. Display a measured zero as 0%, and translate unknown and inapplicable statuses separately. An overall-only response can display the percentage without a flip control.

## Accessibility and failure states

- **FR-13.** Support touch and keyboard throughout. Provide a minimum 44 × 44 CSS pixel bookmark target. Distinguish bookmark states by shape and an accessible pressed state. Keep focus visible on both footer actions. Mark author-written text with its content language.
- **FR-14.** Flipping one card moves focus to the reverse heading and makes the hidden face inert. “Back to innovation” and Escape restore focus to the originating action. Respect reduced motion. Funding, search and unscored cards remain readable at 320 CSS pixels and at 200% text size.
- **FR-15.** Show different states for an empty catalogue, an unmatched query and a service failure. Preserve the query for correction or retry. Keep search and the main entry actions available when highlights cannot load. A private match or saved-state failure keeps the public information usable.

## Acceptance scenarios

| ID | Demonstrable outcome |
| --- | --- |
| AC-01 | In a fresh guest session, find a fourth eligible innovation outside the three highlights by title and then by creator. Open its public detail. Withdraw the page and repeat both searches to verify its removal. |
| AC-02 | With 13 matching public entries, navigate to the second page, switch language, open a detail and return. The query and page survive. A revised query starts on page one. |
| AC-03 | Given three eligible public products, one with four qualifying independent savers remains in the ordinary highlights. A fifth recent qualifying save makes it trend. A repeat saver, the owner's organization and demo activity do not satisfy the threshold. Removing the fifth save removes the trend on the next read. |
| AC-04 | Open public detail with no session. Use the neighboring bookmark, sign in, return to that card, save and reload. The icon is filled and the count increases once. Remove the save and verify both values revert. The count next to the statistic responds to the separate bookmark control. |
| AC-05 | Show a product with three investors in talks, two backers and two published portfolio agreements. A second product managed by the same party can show the same portfolio count with a different backer count and creator. Revoking disclosure updates the affected signal. |
| AC-06 | A guest receives no fit data. An eligible investor can open one card, compare the overall result and all eight aspects with the same mandate on the matching screen, and press Escape to return. Switching acting party prevents reuse of the previous party's result. |
| AC-07 | With missing photo, TKT, institution or eligible funding, a guest still understands the innovation and can open its public page. Verify focus, target size, reflow, reduced motion and both languages on desktop and phone. |
