# 065 · Registration

**Status**: Draft for implementation

**Depends on**: 006, 007, 008, 035, 047, 050

**Covers**: FR01, AC01, AC02, S01, UX-01

**Size**: M

An independent inventor or an individual investor can create a TemuRiset account at `/start` or `/en/start`. Ask for exactly four fields in this order. Present name, email address, password and persona. Label the choices “Inovator” and “Investor” in Indonesian, and “Inventor” and “Investor” in English.

The registration screen keeps the form focused on the four fields and persona choice. [Desktop preview](previews/registration-desktop.png) · [Phone preview](previews/registration-phone.png)

## Form and handoff

The name is a display name and may be shared by different people. Email is the only unique registration field. Show the password length requirement, allow pasting and support password managers. Keep field labels clean without visible “(wajib)” or “(required)” suffixes; on submit, highlight each empty or invalid control in red and display its inline validation message directly beneath the specific field. Place the primary account creation action after persona choice. Offer a separate link for people who already have an account.

Use the interface language and browser time zone as initial preferences. A successful verification creates a personal workspace. Offer a dismissible invitation to complete the profile later in `/settings`. Institution, organization, TKT and additional profile details are optional and do not delay registration or access to the initiating action.

## Acceptance

1. Two people using the same display name and different addresses can each register and verify. A single email address can own only one account. Re-entering an existing address gives the same public acknowledgement and cannot replace that person’s password, name or persona.
2. Missing fields or an invalid password identify the problem and preserve the other entries for correction. An accepted request moves to verification and preserves the original validated return destination.
3. Refreshing an independent registration begins a fresh form. The explicit change-email action may restore the nonsecret registration fields. The visitor re-enters the password when changing the address.

[Product requirements](../../../../../docs/generic/temuriset/01_PRD_TemuRiset_Generic_EN.md) · [Implementation plan](plan.md)
