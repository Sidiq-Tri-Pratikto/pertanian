# Implementation plan · Public and signed-in investor innovation detail

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Extend `GET /api/v1/teasers/inventions/{id}` (`TeaserResponse`) and `GET /api/v1/inventions/{id}/public` (`PublicInventionResponse`) with `portfolio_partnership_count`, `saved_count`, `pitching_investor_count`, and `supporting_investor_count` computed through existing portfolio and relationship queries, plus `managing_party_id` on public-page-enabled teasers only (withheld on investor-news-only teasers).
2. Enhance `TeaserView` with the innovator credit card displaying `PortfolioTrackRecord` (hover/focus/tap tooltip), a **Lihat profil inovator** / **View innovator profile** button linking to `/profiles/{managing_party_id}?dari=...`, and the compact `DetailActivity` bar (`Disimpan`, `Diskusi`, `Pendukung ⓘ`).
3. Build `InvestorInventionView` sharing the TemuRiset teal-and-slate detail visual system while presenting signed-in investor data from `/api/v1/inventions/{id}/public`, `/api/v1/inventions/{id}/fit`, `/api/v1/saved-items`, and `/api/v1/teasers/inventions/{id}`: investor badge, save button, innovator card with track record and profile link, deep product brief, full TKT bar, measured facts with `FactSource`, people/rights claims, full update bodies, eight-dimension `ScoreBreakdown` mandate fit sidebar, and document/pitching access guidance.
4. Wire session-aware rendering in `/temuan/[id]/page.tsx` so signed-in non-owner investors upgrade seamlessly to `InvestorInventionView`, and delegate non-owner investor views in `/inventions/[id]` (`InventionView`) to the same component while keeping owner management screens unchanged.

## Evidence

Add backend integration assertions verifying `managing_party_id` and activity counts stay withheld on investor-news-only teasers (`follow_enabled=false`). Add frontend unit/page/a11y tests for both `TeaserView` (track record + innovator profile CTA) and `InvestorInventionView` (signed-in investor badge, save toggle, mandate fit, deep fields, innovator link). Capture desktop (1440px) and phone (390px) screenshots for both guest and signed-in investor states, verifying zero horizontal overflow in Indonesian and English.
