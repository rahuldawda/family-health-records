# Design review: family setup (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/family-setup.md` and `docs/design/web/family-setup.md`, against NAVIGATION section 7 (roles), CONSENT.md C10 and section 4,
STORY-056, 062, 064, 065, 068, 069 and 092, and DISCOVERY_SUMMARY D9 and D10.

## Verdict: APPROVE (0 blocking, 8 non-blocking)

## Walkthrough: a 70-year-old on FS-1 "About you" (the only family screen she meets in Calm)
1. Her name is prefilled from Google. She leaves it.
2. "Date of birth": on Android, a picker plus typed entry; on the web, three boxes (Day, Month, Year) with the hint "For example 12 3 1954". She types her date, and "Continue" becomes active. The reason line "Add your date of birth" explained why it was not active before.
3. Done. She never sees roles, invites or leave requests in Calm.

Walkthrough: the caregiver adds Grandma, who has no phone. More, Family, "Add a person", name, date of birth, relationship, "Save". Then FS-6: "Read the screens to Grandma", tick "Grandma understood and agreed", "Save". Clear, three steps.

## Findings (all non-blocking)
1. **Both platforms, FS-7 role sheet.** It offers "the four roles", Owner included, and applies the choice at once. Making someone Owner is an ownership transfer, which is not designed (DISCOVERY_SUMMARY D10, and SI-7 rightly offers only three roles). Offer Caregiver, Member and Viewer until D10 is decided. Hurts: the owner, who could hand over ownership by mistake.
2. **Both platforms, FS-9.** "The owner can't leave the group": the glossary word is "family". Hurts: consistency.
3. **Both platforms, FS-4.** The app first asks "Are you this child's parent or legal guardian?" and then asks the person to tick "I am the parent or legal guardian". That is the same question twice, and the "No" answer to the first is not designed. Keep one, and design the "No" path, for example "Ask <child>'s parent to add them". Hurts: a caregiver adding a nephew or niece.
4. **Both platforms, FS-3 and FS-4 against DISCOVERY_SUMMARY D9.** The recommendation includes "your approval" (the owner approves child profiles). No state such as "Waiting for the owner to approve" is drawn. The alternative is workable as drawn; add the state if the owner accepts D9. Hurts: the owner, if D9 is accepted.
5. **Mobile vs web, date entry.** Android uses a picker with typed entry and the web uses three boxes. Both are workable, and I approve the web choice. Recommendation for mobile: make typed entry the default view and the calendar the alternative, so a 70-year-old types in the same way on both. This is not a rule break.
6. **Both platforms, FS-6 (D9 and CONSENT.md section 4).** Option A is designed and option B (the signed form) is not. Compliance recommends B with A as the minimum. A is workable now; B needs a design before friends' families join.
7. **Both platforms, FS-5 main button.** It is "Show Doctor" on Android and "Doctor Mode" on the web. This is covered by the tokens-and-navigation review, finding 2: use "Show Doctor" on both.
8. **Web, FS-2 at 768 and up.** "The row is clickable as a convenience" is not stated here, unlike in the Reports table; it is good that it is not. The name link is the target. The `data-label` table reflow needs the screen-reader check the spec already asks for.

## Consistency check
The IDs, copy, keys, role matrix and the "hidden, not greyed" rule match. The six states are covered on both platforms.

## Accessibility check
Labels sit above the fields, errors name the field, an error summary is used on the web, dates can be typed, roles are radio groups, dialogs return focus, and the remove dialog's first focus is "Cancel". All pass. The confirm dialogs (Remove, Approve) are allowed exceptions under NAVIGATION rule 3.
