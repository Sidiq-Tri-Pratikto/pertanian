# Implementation plan · Public innovator profile

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Add expand-only migration `0034_innovator_profile_cv.py` adding a JSONB `profile_details` column (server default `'{}'::jsonb`) on `parties` and map it onto `PartyRecord`.
2. Extend `app/relationships/model/schema.py` with typed structured mini CV models (`ProfileCv`, `ProfileExperience`, `ProfileEducation`, `ProfileHighlight`), live `PublicProfileStats`, and enriched optional metadata on `PublicInvention`. Keep `cv` optional on `SaveProfileRequest` so existing bio-only clients remain backward compatible.
3. Update `PublicProfileService.read`, `mine`, and `save`: compute live portfolio stats via existing `SqlAlchemyPortfolioRepository.public_cards_by_ids` and `RelationshipService.supporting_investors_by_invention`, expose `cv` only when `party.profile_published` is true, and preserve `Cache-Control: no-store` and dual-consent filtering (AC55–AC57).
4. Revamp `PublicProfileView` (`/profiles/[partyId]` and `/en/profiles/[partyId]`) with `ProfileStats` interactive KPI cards, structured mini CV sidebar (top-ordered on phones), visual portfolio cards with live investor traction pills, dual-consented partnership cards, and validated `?dari=` back navigation. Upgrade `ProfileForm` in `/settings` so innovators can manage their structured mini CV without uploading files.

## Evidence

Add backend integration tests confirming unpublished mini CV data never leaks publicly, published mini CV data renders on the next read, and live stats count published projects and confirmed deals accurately. Add frontend tests covering KPI stats, mini CV sections, portfolio cards, back link, dual-consent omission, and zero axe accessibility violations. Capture desktop (1440px) and phone (390px) previews with zero horizontal overflow in both Indonesian and English.
