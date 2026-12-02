# 068 · Public innovator profile

**Status**: Draft for implementation

**Depends on**: 006, 009, 028, 030, 031, 032, 050, 063

**Covers**: FR18, FR19, AC55, AC56, AC57, S16

**Size**: M

After exploring an innovation, an investor or visitor can click **Lihat profil inovator** / **View innovator profile** to inspect the innovator behind the product at `/profiles/{partyId}` or `/en/profiles/{partyId}`. The page presents real-time portfolio track-record statistics, a structured non-file mini CV (biography, work experience and affiliations, education, focus areas, and highlights), published innovation cards with live investor traction indicators, and confirmed partnerships strictly limited to dual-consented public fields.

[Desktop preview](previews/innovator-profile-desktop.png) · [Phone preview](previews/innovator-profile-phone.png)

## Identity and track-record statistics

Show a validated return link back to the originating innovation when `?dari=` is present (falling back to the public catalogue). Lead with a teal monogram avatar, innovator name, optional role headline, current role and organization, location, and focus/expertise tags—keeping institutional affiliation and academic degrees completely optional for independent inventors.

Display four live-computed KPI track-record cards (four columns on desktop, 2×2 on phones), each with an accessible hover/focus/tap info tooltip explaining its scope:

1. **Published projects** (`published_inventions_count`): total published, non-archived, non-suspended innovations managed by this party, with TKT range when declared.
2. **In investor talks** (`in_talk_inventions_count`): count of projects with publicly shared active pitching proposals or confirmed upcoming meetings, with active investor count.
3. **Confirmed deals** (`deal_count`): publicly disclosed, dual-confirmed partnerships across the portfolio, with distinct backing investor count.
4. **Investor saves** (`total_saved_count`): total verified active account bookmarks across all published public innovations of this innovator.

## Structured mini CV (no file upload)

Present a structured, scannable mini CV card directly on the page rather than asking visitors to download a PDF resume. Mini CV fields (`headline`, `location`, `current_role`, `current_organization`, `expertise`, `experience`, `education`, `highlights`) and biography appear **only** when the party has explicitly enabled public profile publication (`profile_published = true`), matching existing privacy rules.

- **About**: owner-authored biography.
- **Experience & affiliation**: reverse-chronological timeline showing role, organization, period, and short contribution summary.
- **Education**: degree/level, university or institution, graduation year, and field of study.
- **Highlights & recognition**: grants, awards, copyrights/IP, or key publications with issuer and year.

Innovators edit their biography and mini CV fields in `/settings` using clean labels without “(wajib)” / “(required)” suffixes.

## Portfolio and confirmed partnerships

List each published innovation as a visual card with photo (or TemuRiset fallback illustration), sector, stage, optional TKT pill, summary, publicly disclosed funding sought, per-project traction pills (active investor talks, backing investors, verified saves), and a **View innovation** / **Lihat inovasi** link.

Below the portfolio, display confirmed partnerships showing only fields consented by both sides (`effective` projection, AC55). Omit counterpart names and links whenever the `name` field is not mutually permitted, and hide contested partnerships immediately (AC57).

## Acceptance

1. Saving structured mini CV details while `published = false` keeps `bio` and `cv` completely absent from anonymous `GET /api/v1/profiles/{partyId}` responses; publishing reveals them on the next uncached read (`Cache-Control: no-store`).
2. Portfolio statistics reflect live database state (published projects, projects in investor talks, confirmed deals, supporting investors, verified saves) and stay consistent with card and detail metrics.
3. Partnership cards render strictly the dual-consented field intersection and omit counterpart links when `name` is restricted; an unknown party returns a localized not-found state, and a party with nothing published shows an honest empty state.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
