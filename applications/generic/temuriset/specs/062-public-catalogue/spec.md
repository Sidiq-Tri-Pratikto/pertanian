# 062 · Public innovation catalogue

**Status**: Draft for implementation

**Depends on**: 018, 019, 030, 031, 047, 050, 051, 056, 057, 061

**Covers**: FR10, FR11, FR18, FR19, FR25, AC55, AC75, AC76

**Size**: M

A visitor can browse the whole collection at `/cari` or `/en/search`. On the homepage, “Lihat katalog” / “View the catalogue” opens this public gallery for guests and investors. “Ruang investor” opens the signed-in investor workspace.

## Search and navigation

Search a published innovation title or a creator the owner has credited publicly. Trim whitespace, accept accented names and treat punctuation literally. An empty search shows all eligible innovations. Keep the query and page in shareable links through refresh, language changes and a round trip to a product. A new search starts at page one. Offer a return to all innovations whenever a query is active. Distinguish an empty result from an unavailable search service.

## Cards

Use the same card as the homepage. Lead with a real product image when available, title, summary of at most three visible lines and public credit. Show institution and portfolio collaboration count only when supported by public records. The count is plain text. Respect the separate public funding choice and keep the original currency and basis. Show an accessible bookmark icon beside “Lihat inovasi” / “View innovation”.

Place the optional TKT badge over the photo or in a compact header when the photo is absent. Use one horizontal strip with three equal cells in the same order on every card. The bookmark labels verified saves (“Disimpan”), the chat bubble labels discussions (“Diskusi”) and the handshake labels current supporting investors (“Pendukung”). Each cell shows its count. An em dash (—) marks undisclosed activity and has a localized accessible explanation. A measured zero appears as 0. The three statistics are static. Only eligible signed-in investors can flip a card to inspect available match aspects.

## Acceptance

1. With 13 eligible innovations, a guest can reach the thirteenth, find it by its credited maker and return to the original search from its detail view.
2. With funding or maker credit withdrawn, a new read omits that information and the former name stops matching unless it also appears in the title.
3. A guest requesting a bookmark can sign in and return to that card. A qualified investor can save in the active party and inspect available match aspects. A failed private read leaves the public gallery usable.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
