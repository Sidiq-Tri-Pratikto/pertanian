# Implementation plan · Email updates guidance and per-innovation following

**Scope** · [Page specification](spec.md) · [Binding architecture](../../docs/roadmap/architecture.md)

## Delivery sequence

1. Replace the anonymous sector/stage/keyword form in `SubscribeView` (`/langganan` and `/en/subscribe`) with a two-card guidance screen consistent with the public journey header, spacing and focus treatment. Card 1 guides visitors without an account to follow individual innovations via `/cari` (`/en/search`); Card 2 directs broad discovery to investor sign-up (`/start` / `/en/start`) and sign-in.
2. Share the accessible `EmailExample` viewer with innovation detail, using the `follow` (single-innovation update) variant in the active locale so visitors can preview an update email before choosing an innovation. Restore focus to the trigger on close and send no network requests.
3. Remove anonymous broad-subscription promos from the guest homepage footer (replacing with investor account sign-up), the sign-up/sign-in footer (`StartView`) and the unavailable innovation fallback (`UnavailableDetail`).
4. Preserve `/langganan/konfirmasi`, `/langganan/atur`, `/en/subscribe/confirm`, `/en/subscribe/manage`, `POST /api/v1/subscriptions/confirm`, `PUT /api/v1/subscriptions/manage`, `POST /api/v1/subscriptions/unsubscribe` and RFC 8058 one-click unsubscribe so existing links in delivered emails continue working without regression.

## Evidence

Use component and bilingual tests to verify that `/langganan` and `/en/subscribe` present both localized paths, open and close the `follow` email sample cleanly with zero axe violations and emit no API calls, while `ConfirmView`, `ManageView` and `FollowForm` retain full confirmation, preference update and unsubscribe coverage. Verify desktop (1440 px) and phone (390 px) previews with zero horizontal overflow.
