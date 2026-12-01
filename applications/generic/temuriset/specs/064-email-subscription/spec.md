# 064 · Email subscription by interest

**Status**: Draft for implementation

**Depends on**: 046, 050, 053, 060

**Covers**: FR10, FR26, AC85, AC86, AC87

**Size**: M

At `/langganan` and `/en/subscribe`, an investor can subscribe to innovations matching their interests with an email address and at least one topic. A visitor can do this without an account. Explain the difference between relevant alerts and the weekly digest using the wording of the actual subscription.

## Selection and preview

Make the email field and topic controls easy to scan. Offer the supported sectors, stages and up to five keywords. Keep selected interests visible when the visitor corrects an error. A localized, captioned screenshot lets the visitor inspect a sample **weekly digest** before providing their address. The example shows a product, the reason it was included and a way to manage interests. Label it as a sample.

## Confirmation and management

A successful request prompts the visitor to check their inbox. Use the same response for a new address, an account holder and an existing subscriber. Confirmation enables delivery. The localized confirmation and management destinations remain `/langganan/konfirmasi` and `/langganan/atur`, with English equivalents `/en/subscribe/confirm` and `/en/subscribe/manage`. Following an individual innovation is a separate choice on its public page.

## Acceptance

1. A visitor can inspect and close the sample using a keyboard or touch without sending a subscription request.
2. Submitting only an email identifies the missing topic without clearing the address. A valid address plus a topic yields the same acknowledgement for new and existing subscribers.
3. Confirmation activates the selected interests. A subscriber can change interests or unsubscribe from a valid management link without signing in. After unsubscription, queued alerts are suppressed.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
