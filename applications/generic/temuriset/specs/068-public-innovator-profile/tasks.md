# Tasks: Public innovator profile (068)

**Input**: Design documents from `specs/068-public-innovator-profile/`
**Prerequisites**: [spec.md](spec.md), [plan.md](plan.md)
**Covers**: FR18, FR19, AC55, AC56, AC57, S16

## Analysis summary (consistency check)

- **Spec 031 privacy & caching**: `bio` and `cv` are exposed only when `party.profile_published` is `true`; `nothing_published = not (bio or cv or inventions or relationships)`; `Cache-Control: no-store` and dual-consent filtering (AC55–AC57) remain enforced on every read.
- **Spec 063 cross-navigation**: `?dari=` return link from innovation detail pages is validated against open redirects (`startsWith('/') && !startsWith('//')`) with fallback to `/cari` / `/en/search`.
- **Expand-only migration**: `0034_innovator_profile_cv.py` (`down_revision = "0033"`) adds `parties.profile_details JSONB NOT NULL DEFAULT '{}'::jsonb` with zero constraints on existing tables, preserving zero-downtime compatibility (`migration_compat.sh`).
- **Backward compatibility**: `SaveProfileRequest.cv` is optional (`None` default) so bio-only API callers continue working unchanged.

---

## Phase 1: Database & Backend API

- [x] T001 Add expand-only migration `applications/temuriset-api/migrations/versions/0034_innovator_profile_cv.py` adding `profile_details` JSONB column (server default `'{}'::jsonb`) on `parties`
- [x] T002 Map `profile_details` onto `PartyRecord` in `applications/temuriset-api/app/access/repository/sqlalchemy/models.py`
- [x] T003 Add `published_profile_rows` query in `applications/temuriset-api/app/portfolio/repository/sqlalchemy/repository.py` and `published_profile_inventions` helper in `applications/temuriset-api/app/portfolio/service/service.py` (excluding archived and suspended listings)
- [x] T004 Extend `applications/temuriset-api/app/relationships/model/schema.py` with `ProfileEducation`, `ProfileExperience`, `ProfileHighlight`, `ProfileCv`, `PublicProfileStats`, optional `cv` on `SaveProfileRequest`/`ProfileResponse`, enriched `PublicInvention`, and `cv`/`stats` on `PublicProfileResponse`
- [x] T005 Update `applications/temuriset-api/app/relationships/service/public_profile.py` to compute live portfolio statistics (`public_cards_by_ids`, `supporting_investors_by_invention`), gate `cv` behind `profile_published`, and persist `profile_details` on `save`
- [x] T006 Add backend integration tests in `applications/temuriset-api/tests/integration/relationships/test_profiles.py` verifying unpublished mini CV privacy, published mini CV visibility, and live portfolio/deal statistics

## Phase 2: Contracts & Frontend Implementation

- [x] T007 Regenerate OpenAPI spec (`applications/temuriset-api/openapi.json`) and TypeScript types (`applications/temuriset-web/src/api/schema.generated.ts`)
- [x] T008 Export `ProfileCv` and `ProfileStats` types in `applications/temuriset-web/src/features/relationships/model.ts`
- [x] T009 Add Indonesian & English public profile copy to `applications/temuriset-web/src/features/i18n/id.ts` and `en.ts`, and `ProfileForm` English strings to `src/features/i18n/app-en/core.ts`
- [x] T010 Create interactive KPI component `applications/temuriset-web/src/views/relationships/ProfileStats.tsx` and styles `applications/temuriset-web/src/views/relationships/profile.module.css`
- [x] T011 Revamp `applications/temuriset-web/src/views/relationships/PublicProfileView.tsx` and `applications/temuriset-web/src/app/profiles/[partyId]/page.tsx` (validated `?dari=` back link, monogram hero, 4 KPI cards, structured mini CV sidebar, visual portfolio cards with traction pills, dual-consented partnerships, metadata & alternates)
- [x] T012 Upgrade `applications/temuriset-web/src/features/relationships/ProfileForm.tsx` so innovators manage biography and structured mini CV fields in `/settings` without file uploads or `(wajib)` suffixes
- [x] T013 Add frontend unit & axe accessibility tests in `applications/temuriset-web/tests/relationships.test.tsx` covering KPI stats, mini CV sections, portfolio cards, back link, and dual-consent omission

## Phase 3: Verification, Production DB Migration & Release

- [x] T014 Run `pre-commit --all-files`, `make reset-db`, `make check`, `make build`, `make e2e`, and verify expand-only migration compatibility
- [x] T015 Apply additive migration `0033 → 0034` to Neon production database and verify schema & `alembic_version`
- [x] T016 Open PR following Conventional Commits & GDP Labs template, confirm all CI/CD and Vercel checks pass, squash-merge into `main`, and verify live production endpoints
