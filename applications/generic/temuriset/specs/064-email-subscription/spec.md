# 064 · Email updates guidance and per-innovation following

**Status**: Draft for implementation

**Depends on**: 006, 046, 050, 053, 060, 062, 063

**Covers**: FR10, FR26, AC85, AC86, AC87

**Size**: S

Email updates without an account focus strictly on following specific innovations one by one from each innovation’s public page (`/temuan/{id}` or `/en/inventions/{id}`). Visitors who want broad ongoing updates on new innovations across sectors or investment criteria are directed to create an investor account instead of submitting an anonymous platform-wide topic form.

The guidance screen compares per-innovation email following without an account against tracking new innovations with an investor account. [Desktop preview](previews/email-updates-desktop.png) · [Phone preview](previews/email-updates-phone.png)

## Focused paths at `/langganan` and `/en/subscribe`

Keep `/langganan` and `/en/subscribe` reachable as a clear, two-path guidance page in Indonesian and English (and remove anonymous topic-subscription promos from the homepage footer and registration/sign-in screens):

1. **Follow specific innovations without an account.** Explain that guests can pick one or a few innovations in the public catalogue and enter their email on each innovation’s page. Include a localized, captioned preview of a sample **single-innovation update** email so visitors can inspect what they will receive before navigating to `/cari` or `/en/search`.
2. **Track new innovations broadly with an investor account.** Explain the benefits of creating an investor account (published progress, mandate fit scores, saved innovations and permissioned documents) and link directly to `/start` / `/en/start` (plus sign-in).

## Preserved confirmation and management routes

Existing subscriber confirmation and management destinations remain live at `/langganan/konfirmasi`, `/langganan/atur`, `/en/subscribe/confirm` and `/en/subscribe/manage`, along with the existing RFC 8058 one-click unsubscribe endpoints, so links in previously delivered emails continue to confirm, adjust language/interests or unsubscribe cleanly without signing in.

## Acceptance

1. Opening `/langganan` or `/en/subscribe` shows the two clear paths (per-innovation following via the catalogue and broad tracking via investor registration) with no anonymous platform-wide topic signup form.
2. A visitor can open and close the localized single-innovation sample email using keyboard or touch without sending any network request, then navigate to the catalogue or registration in the same locale.
3. Existing confirmation, preference management and one-click unsubscribe links at `/langganan/konfirmasi`, `/langganan/atur` and their English equivalents keep functioning and suppress further alerts after unsubscription.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
