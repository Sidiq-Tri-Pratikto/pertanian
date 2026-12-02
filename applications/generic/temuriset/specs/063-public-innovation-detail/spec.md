# 063 · Public innovation detail

**Status**: Draft for implementation

**Depends on**: 010, 046, 050, 051, 052, 053, 056, 060, 062

**Covers**: FR04, FR05, FR25, FR26, AC12, AC74, AC76, AC87

**Size**: M

Someone following a shared link to `/temuan/{id}` or `/en/inventions/{id}` can learn what the product does, who made it and what its maker has shared. Use the existing teal and slate palette, a real product photo when supplied and a readable single-column sequence on phones.

The public innovation detail shows the summary, timeline, investor access panel and single-innovation email follow form. [Desktop preview](previews/innovation-detail-desktop.png) · [Phone preview](previews/innovation-detail-phone.png) · [Sample email desktop](previews/follow-email-sample-desktop.png) · [Sample email phone](previews/follow-email-sample-phone.png)

## Public story

Lead with the innovation title and summary. Display the credited maker, institution, field-test note, TKT and funding according to their respective disclosure settings. Keep funding scope, currency, basis and period together. Mark the language of owner-authored text when it differs from the interface. A visitor arriving from search can return to the same query and page.

On a public-page-enabled innovation, show “Kabar terbaru” / “Latest updates” with up to three published updates, newest first. Show their dates, titles and short excerpts where these add information. An innovation with no public updates gets an honest empty state.

## Following and investor access

Before supplying an address, a visitor can open a labelled screenshot of a sample **single-innovation update** email. Include a readable description, a close control and a return to the follow form. Omit “(wajib)” or “(required)” suffixes from the email label and show a red inline validation message directly below the input if submitted empty or invalid. Submitting an email starts confirmation for this innovation only. Offer a separate investor account action. Name the benefits in short phrases: published progress and plans, fit against an active mandate when available, and documents the innovator has shared with this investor. Account creation or verification by itself grants no file access.

## Acceptance

1. Given four public updates and a newer draft, only the three newest public updates appear. Unpublishing one removes it on a fresh read.
2. A guest can view and close the localized sample without typing or sending anything. They can return to the same innovation after signing in.
3. An unavailable link returns a localized 404. An investor-news-only teaser retains its limited fields and indexing rules. Private document names, identifiers and download links stay outside the public response.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
