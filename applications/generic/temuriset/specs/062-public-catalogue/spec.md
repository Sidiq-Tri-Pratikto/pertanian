# 062 · Public innovation catalogue

**Status**: Built, awaiting review

**Depends on**: 018, 019, 030, 031, 047, 050, 051, 056, 057, 061

**Covers**: FR10, FR11, FR18, FR19, FR25, AC55, AC75, AC76

**Size**: M

A visitor can browse and search the whole public collection at `/cari` or `/en/search`. From the homepage, “Lihat semua katalog” / “View full catalogue” opens the unfiltered gallery for guests and investors, even when no innovation qualifies for the monthly selection. “Ruang investor” opens the signed-in investor workspace.

The public catalogue shows its search field and all four fictional innovations. Guest view: [Desktop preview](previews/public-catalogue-desktop.png) · [Phone preview](previews/public-catalogue-phone.png). Signed-in investor view (with overall match percentage and card-flip trigger): [Investor desktop preview](previews/public-catalogue-investor-desktop.png) · [Investor phone preview](previews/public-catalogue-investor-phone.png).

## Search and navigation

Place a labelled search field and submit action near the catalogue heading. Pressing Enter or submitting “Cari” / “Search” matches a case-insensitive substring of the published title or publicly credited creator or team name. Trim whitespace, accept accented names and treat punctuation literally. A blank query browses every eligible innovation, including products with no saves this month. List up to 12 per page by publication date descending, then stable ID ascending. Show a total only when the results fit on one page. Keep the query and page in shareable links through refresh, language changes and a round trip to a product. A new search starts at page one. Offer a return to all innovations whenever a query is active. Distinguish an empty result from an unavailable search service.

## Cards

Use the same card as the homepage. Lead with a 16:9 cover, a title, a summary of at most three visible lines and the public credit. A published photo uses its supplied alt text. If the photo is absent or fails to load, the same space shows generic artwork in the brand palette and the label “Ilustrasi” / “Illustration”. Only fallback covers carry this label. Show institution and portfolio collaboration count only when supported by public records. The count is plain text. Respect the separate public funding choice and keep the original currency and basis. Show an accessible bookmark icon beside “Lihat inovasi” / “View innovation”.

Keep the sector and optional TKT in the same position over either cover. Use one horizontal strip with three equal cells in the same order on every card. The bookmark labels verified saves (“Disimpan”), the chat bubble labels discussions (“Diskusi”) and the handshake labels current supporting investors (“Pendukung”). Each cell displays a non-negative numeric count (`0` when zero or undisclosed, without em dashes) and exposes an accessible hover, focus and tap tooltip explaining the signal, with a subtle info cue on the investor icon and portfolio track record. Eligible signed-in investors (including demo investors in demo mode) see the rounded fit strip directly above the footer actions with a circular overall match percentage gauge, qualitative tier, and `↻ Detail` flip pill, and can flip each matched card to inspect its eight match aspects; if no card has a computed fit yet, show a concise notice linking to mandate management (`/opportunities`).

TetesTepat illustrates the shared cover when a listing has no published photo. [Desktop card](previews/default-cover-desktop.png) · [Phone card](previews/default-cover-phone.png)

## Acceptance

1. With 13 eligible innovations, a guest follows the homepage catalogue link, reaches the thirteenth item, and finds it by its credited maker even with zero saves this month. Changing language, visiting its detail and returning preserve the search term and page.
2. With funding or maker credit withdrawn, a new read omits that information and the former name stops matching unless it also appears in the title.
3. A guest requesting a bookmark can sign in and return to that card. A qualified investor can save in the active party and inspect available match aspects. A failed private read leaves the public gallery usable.
4. Compare a photo card with a missing-image card such as TetesTepat and a card whose photo request fails. The grid keeps a consistent cover height, each fallback shows the localized label, and the products remain searchable and openable.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
