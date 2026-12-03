# 061 · Public homepage and monthly stars

**Status** Built, awaiting review · **Languages** Indonesian and English

**Depends on**: 006, 018, 019, 030, 031, 047, 050, 051, 056, 057

**Covers**: FR10, FR11, FR18, FR19, FR25, AC28, AC30, AC52, AC53, AC56, AC57, AC76, AC77

## Purpose

Help a visitor find an innovation, understand what it does and what support it needs, and open its public page before creating an account. Independent makers, teams, businesses, communities and researchers can submit an early idea. Institutional affiliation and a Technology Readiness Level (TKT) assessment are optional.

The homepage features the current month’s most-saved innovations and links to the full catalogue. The [public catalogue specification](../062-public-catalogue/spec.md) covers searching by innovation title or public creator name. The [innovation detail](../063-public-innovation-detail/spec.md) and [registration](../065-registration/spec.md) specifications cover the next step after a visitor opens a product or decides to join. [Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)

The homepage shows three fictional innovations ranked by qualifying saves. Guest view: [Desktop preview](previews/monthly-homepage-desktop.png) · [Phone preview](previews/monthly-homepage-phone.png). Signed-in investor view (with overall match percentage and card-flip trigger): [Investor desktop preview](previews/monthly-homepage-investor-desktop.png) · [Investor phone preview](previews/monthly-homepage-investor-phone.png).

## Entry points and layout

| Visitor | Homepage experience |
| --- | --- |
| Guest | Show the public homepage at `/` and `/en`. The header offers language switching and sign-in. The maker prompt links to the existing registration journey and then to the innovation workspace. |
| Signed-in investor or partner | Show the same monthly selection and public catalogue link as for guests. The workspace link opens investor discovery. Offer bookmarking in the active party and private match information when the investor qualifies. |
| Signed-in inventor | Opening the homepage leads to the existing inventor workspace. A shared public search or product URL remains directly readable. |

Use the existing TemuRiset teal and slate palette, logo, typography and focus styles. Place the catalogue link below the main heading. Set the compact maker prompt and submission action beside it on desktop and below it on phones. In investor mode, the secondary area introduces fit and links to the monthly selection. For guests, the footer invites visitors who want ongoing updates across innovations to create an investor account; following individual innovations without an account lives on each innovation’s public page.

| Interface copy | Indonesian | English |
| --- | --- | --- |
| Homepage heading | Temukan inovasi yang ingin Anda dukung | Find an innovation you want to support |
| Catalogue action | Lihat semua katalog | View full catalogue |
| Maker action | Ajukan inovasi | Submit an innovation |
| Monthly selection heading | Stars of the month | Stars of the month |
| Public detail / investor fit | Lihat inovasi / Kecocokan · Detail | View innovation / Match · Detail |

## Monthly selection and catalogue access

- **FR-01 · Catalogue entry.** On both homepage routes, the primary catalogue link opens an unfiltered catalogue in the current language. Search by title or public creator name lives at `/cari` and `/en/search` and works without a session.
- **FR-02 · Section.** Use one section headed exactly “Stars of the month” in both locales. A short localized line explains that investor saves this month determine the selection. Render one ranked list in a row on a wide desktop and in the same order down the phone screen.
- **FR-03 · Visibility.** Monthly candidates need a current published version, an owner-enabled public page and eligibility under moderation. A product published in an earlier month can qualify. Re-evaluate publication and disclosure on every read. Withdrawing a page removes it from both the monthly selection and catalogue.
- **FR-04 · Ranking.** Count current saves created from midnight on the first day of the month in Asia/Jakarta through the time of the request. Each independent, active, email-verified investor and each represented party count at most once per innovation. Exclude demo accounts, self-saves and members of the managing organization. Rank innovations with at least one qualifying save by count descending, then most recent publication, then stable innovation ID ascending. Show the first three.
- **FR-05 · Short lists.** One or two qualifying products produce one or two cards. When none qualifies, keep the section heading, explain that the month has no selection yet and keep the catalogue accessible. Public products with zero qualifying saves are available in the catalogue.

## Homepage card

| Reading order | Content and interaction |
| --- | --- |
| 1. Product | Reserve a 16:9 cover on every card. Display the published product photo with its supplied alternative text. If no photo is published or the image fails to load, show a generic teal-and-slate illustration with a visible “Ilustrasi” / “Illustration” label. The artwork is decorative and the label appears only on the fallback. Keep the sector on the left and optional TKT on the right over either cover. Opening TKT by touch or keyboard explains the inventor-declared level. Show the title followed by a benefit-oriented summary capped at three visible lines. |
| 2. People | Show the published creator or team name directly, then the institution if supplied. Each is optional. The visible name needs no “By” prefix. The portfolio track record appears here when eligible. |
| 3. Funding | Use an accent strip for “Funding needed”. Display the owner-disclosed amount or range, currency and recurring basis directly on the card. A current published version must have a deliberately selected, eligible project funding request. Show “Not disclosed” when this condition fails. |
| 4. Public activity | Use one horizontal strip with three equal cells. Each shows an icon and count above a one-word label. The bookmark is **Disimpan / Saved**, the chat bubble is **Diskusi / In talks**, and the handshake is **Pendukung / Backers**. Keep all three in place on narrow screens. Display **0** consistently when a public count is zero or undisclosed — do not mix **0** and em dashes (**—**) across cards. Show a subtle info icon beside the investor **Pendukung / Backers** label, and display a styled tooltip on mouse hover, keyboard focus or tap over each metric cell explaining what the count measures (dismissible with Escape or tapping outside without opening the card link). The metrics are informational. The bookmark action stays in the footer. |
| 5. Private fit | A signed-in investor with an evaluated mandate sees a soft teal rounded fit strip directly above the footer actions featuring a circular progress ring with the conservative overall percentage (for example, `54%`), the localized heading and qualitative fit tier (**Kecocokan** · *Sangat sesuai / Cukup sesuai / Kurang sesuai* or **Match** · *Strong / Potential / Weak match*), and a pill **↻ Detail** action on the right. Activating the strip flips this card to reveal its reverse 8-aspect breakdown face. Guests never see private fit data. |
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
| **FR-06 · Saved by people** | Count distinct active, verified accounts with a current save across personal and organization contexts. Exclude demo and unattributed saves. This all-time current count can differ from the independent investor saves that determine the monthly ranking. Saver identities stay private. |
| **FR-07 · In talks** | When the owner enables it, count distinct investors with an approved pitch for this innovation and a live scheduling proposal or confirmed upcoming meeting. An investor with multiple qualifying slots counts once. Return **0** both when disclosed and empty and when withheld so private pitches stay undisclosed without displaying an em dash; clarify in the hover tooltip that the figure reflects publicly shared scheduled talks. |
| **FR-08 · Backers** | Count distinct investors already supporting this innovation through a started, jointly confirmed, publicly disclosable equity agreement or qualifying funded project. A project needs evidence of funding on both sides and a positive disclosed amount. Count each investor once and show an explicit zero when no public backer qualifies. |
| **FR-09 · Portfolio partnerships** | Count each started project, license or equity agreement once for the actual managing party on the innovation side when independent signers on both sides confirmed the same version and its effective public disclosure. Honor disputes and restrictions. A shared display name, popularity or number of saves supplies no evidence. |

Show a positive portfolio count as static text with a handshake icon and a sibling info trigger, for example “2 kerja sama di portofolio” / “2 portfolio partnerships”, revealing a concise tooltip on hover, focus or tap without wrapping the count in a dropdown or disclosure. An empty count has no label. Several products can credit different creators while sharing the same manager and partnership count. This distinction also keeps the product's backer total meaningful.

### Bookmark and investor match

- **FR-10 · Bookmark.** A guest selecting the bookmark enters localized sign-in. Signing in as an investor returns them to the original card. Authenticated investors must deliberately toggle the bookmark to create or remove a save. Use an outlined icon for unsaved and a filled icon for saved, with a product-specific accessible name, tooltip and pressed state. Refresh both the private state and public count after a successful write. Expired sessions return through sign-in. A failed save shows retry feedback. An unknown saved state offers a reload.
- **FR-11 · Match eligibility.** Use the active party of a verified investor account and the existing matching engine. In demo deployments (`DEMO_MODE=true`), labelled demo investor accounts may also preview their own private read-only fit scores on cards (matching the detail and matching screens) while remaining strictly excluded from public save counts and monthly rankings (FR-04, FR-06); outside demo mode, demo accounts receive no scores. Select the best eligible, relevant and available mandate that meets the engine's coverage threshold. Show its conservative overall percentage once on the front face. Guests receive only public fields. If a signed-in investor has no computed fit yet (for example, no active mandate configured), the card remains usable and the page shows a concise notice linking to mandate management (`/opportunities`).
- **FR-12 · Reverse face.** Show the innovation title, overall fit, mandate title when available, and the eight aspects from the same evaluation. Use the matching screen’s labels and order — Field, Topic and product detail, Stage and TKT, Funding, Form of partnership, Required items, Evidence, Investor availability. Display a measured zero as 0%, and translate unknown and inapplicable statuses separately. An overall-only response can display the percentage without a flip control. Front face (investor): [Desktop card front](previews/investor-card-front-desktop.png) · [Phone card front](previews/investor-card-front-phone.png). Reverse face (flipped): [Desktop fit card](previews/investor-fit-desktop.png) · [Phone fit card](previews/investor-fit-phone.png).

## Accessibility and failure states

- **FR-13.** Support touch and keyboard throughout. Provide a minimum 44 × 44 CSS pixel bookmark target. Distinguish bookmark states by shape and an accessible pressed state. Keep focus visible on both footer actions. Mark author-written text with its content language.
- **FR-14.** Flipping one card moves focus to the reverse heading and makes the hidden face inert. “Back to innovation” and Escape restore focus to the originating action. Respect reduced motion. The catalogue action, funding and unscored cards remain readable at 320 CSS pixels and at 200% text size.
- **FR-15.** Distinguish a month with no qualifying saves from a service failure. Keep the catalogue and maker actions available in both cases. A private match or saved-state failure keeps the public information usable.

## Acceptance scenarios

| ID | Demonstrable outcome |
| --- | --- |
| AC-01 | From either localized homepage a guest can reach the catalogue with one action and search there by title or creator, including products outside the three monthly stars. The homepage exposes a catalogue link and the catalogue exposes the search field. |
| AC-02 | One and two qualifying products yield lists of the corresponding size. With no qualifying saves, the monthly empty state appears. The catalogue still lists every eligible public product, and a service error has its own message. |
| AC-03 | With four public products receiving 4, 3, 2 and 1 qualifying saves this month, show the first three under the single heading. Test a tie, a repeated saver, a represented party, an older publication and a withdrawn save. A save at Jakarta midnight on the first day counts for the new month. A save one second earlier belongs to the previous month. |
| AC-04 | Open public detail with no session. Use the neighboring bookmark, sign in, return to that card, save and reload. The icon is filled and the count increases once. Remove the save and verify both values revert. The count next to the statistic responds to the separate bookmark control. |
| AC-05 | Show a product with three investors in talks, two backers and two published portfolio agreements. A second product managed by the same party can show the same portfolio count with a different backer count and creator. Revoking disclosure updates the affected signal. |
| AC-06 | A guest receives no fit data. An eligible investor can open one card, compare the overall result and all eight aspects with the same mandate on the matching screen, and press Escape to return. Switching acting party prevents reuse of the previous party's result. |
| AC-07 | Compare cards with a published photo, an absent photo and a photo request that fails. Each cover has the same 16:9 ratio. Only the latter two show the labelled illustration. The public detail action and optional TKT work in all three states. Verify missing institution or funding, focus, target size, reflow, reduced motion and both locales on desktop and phone. |
