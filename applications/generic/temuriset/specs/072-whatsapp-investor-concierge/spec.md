# 072 · WhatsApp investor concierge (TKT, documents & pitching scheduling)

**Status**: Draft
**Depends on**: 071, 010, 023, 025, 027, 028, 055, 063, 068
**Covers**: None (post-PRD WhatsApp AI assistant milestone, slice 4 of 5: `069`–`073`)
**Size**: M
**Flips**: none (registers Flow 2 investor concierge tools in the existing WhatsApp agent)

## Overview

Turn one-way WhatsApp alerts into two-way investor due-diligence and collaboration conversations. Investors can search published innovations, inspect public summaries and innovator profiles, check TKT (Tingkat Kesiapterapan Teknologi) readiness completeness with honest unknown reporting, inspect permission-checked document availability without ever sending private files over WhatsApp, and coordinate race-safe pitching/meeting scheduling via explicit confirmation.

## User scenarios & acceptance

### 1. Public discovery, innovation details, and TKT readiness completeness

1. **Given** an investor (guest or registered) searches for innovations by topic, sector, stage, or minimum TKT (or replies directly to a recent alert using the chat's active innovation context), **When** processed, **Then** the assistant returns concise public summaries, publicly disclosed funding (preserving exact currency, subject, basis, and period), public innovator profile links (`068`), and clear demo labels when running in demo mode.
2. **Given** an investor asks about an innovation's TKT completeness (e.g., `"Kelengkapan TKT-nya gimana?"`), **When** queried, **Then** the assistant reports the declared TKT level (`1`–`9`), official meaning and readiness group, owner note, self-declared provenance, whether supporting evidence is attached, and current-versus-planned facts (richer facts for verified registered investors); if TKT is undeclared, it reports `"Belum ditentukan"` (unknown), never zero or failure.

### 2. Permission-checked document inquiries (deliberate disclosure)

1. **Given** a verified registered investor **with** an active document grant on a submitted pitch asks about documents, **When** queried, **Then** the assistant lists granted document titles, versions, review states, and authenticated TemuRiset web retrieval links—stating plainly that downloaded copies cannot be recalled if access is later revoked, and **never** sending raw private file bytes over WhatsApp.
2. **Given** a verified registered investor **without** an active document grant asks about private documents, **When** queried, **Then** private filenames and contents are never exposed; the assistant reports only publicly permitted evidence presence and explains how to request access through pitching.
3. **Given** an unlinked guest asks to view private documents, **When** processed, **Then** no private metadata is disclosed and the assistant offers to register/link an investor account directly in WhatsApp.

### 3. Conversational, race-safe pitching and meeting scheduling

1. **Given** a verified registered investor with scheduling capability on an approved pitch asks to schedule a pitching session (e.g., `"Jadwalin pitching Kamis jam 10 atau Jumat jam 14 WIB"`), **When** 2–5 valid future slots (30 or 60 minutes), timezone, agenda, and optional link are gathered, **Then** the assistant summarizes the exact proposal in the investor's timezone (WIB/WITA/WIT or account timezone) and pauses for explicit `"YA"`/`"BATAL"` confirmation (Slice `070` confirmation gate).
2. **Given** the investor confirms within the 5-minute confirmation window, **When** executed, **Then** the proposal or slot acceptance commits idempotently through TemuRiset's race-safe scheduling rules, notifies the counterpart via the existing notification pipeline, and replies with confirmed schedule details; duplicate confirmations never double-book.
3. **Given** an open innovator schedule proposal already exists on the approved pitch, **When** the investor accepts a slot via WhatsApp, **Then** available slots are displayed in the investor's timezone and booked after confirmation; if a booking conflict occurs, the assistant reports the conflict cleanly while keeping remaining open slots intact.
4. **Given** a verified registered investor asks to schedule pitching for an innovation with **no** approved pitch for their party, **When** checked, **Then** no unauthorized booking is created; the assistant reports any pending pitch status or provides an authenticated deep link to the innovation (`063`) and investor workspace.
5. **Given** an unlinked guest asks to schedule pitching, **When** processed, **Then** the assistant explains that scheduling requires a verified investor account and offers to start passwordless onboarding in chat.

## Functional requirements

- **IC-01 (Public discovery & details)**: Expose public innovation search and detail tools querying `DiscoveryService` and `PortfolioService` public projections only, updating `active_invention_id` when a single innovation is focused, and preserving funding wording without valuation or currency conversion.
- **IC-02 (Honest TKT readiness)**: Expose a TKT completeness tool returning declared TKT (`1`–`9`), meaning, group, note, `SELF_DECLARED` provenance, evidence presence, and current vs. planned facts, representing undeclared TKT strictly as unknown (`"Belum ditentukan"`).
- **IC-03 (Deny-by-default documents)**: Re-resolve the live `Principal` and check `app/access/service/policy.py` + `DocumentService` grants on every document inquiry; return authenticated web links + non-recallable notice for granted docs only, never raw files or ungranted private filenames.
- **IC-04 (Race-safe scheduling with confirmation)**: Expose pitch/schedule context reading and confirmed `MUTATING` tools for proposing 2–5 slots (30 or 60 min, timezone-aware) and accepting open proposals strictly through `SchedulingService` with deterministic `Idempotency-Key`, `expected_version`, and recoverable `BOOKING_CONFLICT` handling.
- **IC-05 (Product boundaries)**: Decline requests for investment advice, automated valuation, money handling, patentability/legal ownership opinions, or direct creation of new pitches/autonomous partnership confirmations in chat.

## Success criteria

- 100% of TKT and document inquiries pass privacy & isolation tests with 0 exposures of drafts, private documents, ungranted filenames, or synthetic secrets, and report undeclared TKT as `"Belum ditentukan"`.
- 100% of WhatsApp meeting proposals and slot acceptances require explicit confirmation, obey race-safe booking with zero double-bookings under duplicate retries, and handle `BOOKING_CONFLICT` without losing remaining slots.

[Implementation plan](plan.md)
