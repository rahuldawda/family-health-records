# STORY-120: Home keeps its order, and nothing moves under a finger

- **Role:** a caregiver who needs the emergency card at once; an older parent who presses a button just as the page changes.
- **Goal:** the emergency card is always near the top of Home, Settings and "Sign out" are where they belong, and a button stays where it was when it first appeared.
- **Reason:** design-manager, 23 Dec 2026, agreed by the team lead: the emergency card must not wait behind results that load, and a press must never land on something else.
- **Linked:** `docs/home-order` 831c2741 (the order) and 22636c68 (rule 11): NAVIGATION.md, "Home region order" and rule 11; `docs/design/mobile/calm-mode.md` CM-3, CM-5; `docs/design/web/calm-mode.md`; `docs/design/contracts/S5-B4.md`; REQ-016, REQ-019, REQ-027, REQ-028; STORY-013, 014 ("Values to check"), 028 (summary), 051 (emergency card), 058 (person button), 089 (update banner), 105 (Settings as grouped lists).
- **Slice:** 5, after PR #114 (S5-B8), before the first family build. Needs PR #125 for the real "Values to check" card and PR #155 for the update banner and the kept room of the person button. **Release:** v1, web and Android.
- **Size:** one PR. If it grows too big: AC1 and AC2 first, AC3 to AC8 second.

## Acceptance criteria
Tests: order = `apps/web/test/STORY-120.home-order.test.tsx` and `apps/mobile/test/STORY-120.home-order.test.tsx`; still = `apps/web/test/STORY-120.home-still.test.tsx` and `apps/mobile/test/STORY-120.home-still.test.tsx`; browser = `e2e/web/STORY-120-home-still.spec.ts`. Every criterion is tested in Standard and in Calm, unless it names one look.
1. **The emergency card's place. Given** Home with a summary and values to check, **then** "Emergency card" follows the person button and "Show Doctor" (when built), and stands before the summary and "Values to check", in screen order and in focus order. Where Calm pins "Show Doctor" above the tabs, only that button's place on the screen differs. *(UI-web, UI-mobile: order; browser, with the Tab key)*
2. **Settings and "Sign out". Given** Standard, and an Owner, a Caregiver, a Member and a Viewer, each signed in, **then** Home has no "Settings" and no "Sign out", More has "Settings", and "Sign out" is a text button under the Settings group, the last thing before "Back", and signs the person out. **Given** Calm, **then** nothing changes: "Settings" is in the top bar and "Sign out" is last in Settings. The pages before Home keep their own "Sign out" (consent, "Please read", and an account that is being deleted). *(UI-web, UI-mobile: order, one case per role and look)*
3. **Nothing moves. Given** the answers that Home waits for (the people, the summary, the number of values to check, who may add a report, and on Android the update offer), **when** each one is held back in turn while the others have arrived, and then comes, **then** no control has a different place from where it first appeared. *(browser, by measured position at 360 and 1280 wide; UI-web, UI-mobile: still, by what is drawn above each control)*
4. **The emergency card never waits. Given** that none of those answers has come, **then** "Emergency card" is there and opens. *(UI-web, UI-mobile: still)*
5. **The person button. Given** the people are still loading, **then** its room is kept from the first draw, and stays empty when there is only one person. **Given** the lines "not saved" or "person gone", or the box that says the people could not be loaded, **then** they stand after "Emergency card" and before the results. *(UI-web, UI-mobile: still)*
6. **The results come together. Given** the summary (or the waiting panel), "Values to check" and, where it does not float, "Add a report" (web in both looks, Android in Calm), **then** they are drawn once, together, when each of the three answers has come or failed. Until then there is one line, "Loading results...", and nothing to press below it. The web's drop area comes with "Add a report". In Standard on Android the floating "Add a report" does not wait for the results. *(UI-web, UI-mobile: still; browser)*
7. **One part fails. Given** one of the three fails or reaches its time limit, **then** its own error stands in its place and the other two are shown as usual. *(UI-web, UI-mobile: still)*
8. **A newer answer later. Given** Home is drawn and a later read brings something new, **when** a finger or a mouse button is down, **then** the results change only after it is lifted. *(UI-web, UI-mobile: still)*
9. **The update banner (Android). Given** a newer version was known before Home was drawn, **then** the banner is there from the start. **Given** it is found later, **then** it waits until Home is opened again or the app comes to the front. The web has no banner. *(UI-mobile: still)*
10. **"Values to check" comes first while a value waits (OD-046, 25 Dec 2026). Given** a value waits, **then** the card stands above the results, in screen order and focus order; on the wide Standard web page (1280 and up) it stands beside the results and comes before them in the focus order. **Given** nothing waits, **then** the card is not there. **When** the last value is checked and Home opens after the server has accepted the answer, **then** the results are in their final place from the first draw; an answer that was refused keeps the card. The one exception: "Home" pressed while "Undo" still shows (Standard web) draws Home at once, and the card goes when the server accepts. *(UI-web, UI-mobile: `STORY-120.home-check-card.test.tsx`, `STORY-120.OD-046-*.test.tsx`; browser: `STORY-120-home-check-card.spec.ts`)*
11. **The count cannot be read. Given** the "Values to check" box says so, **when** "Try again" is pressed, **then** the box stays in place, with the button off, until the answer comes; a slow save that ends after the review was left never changes the screen the person is on. *(UI-web, UI-mobile: `STORY-120.OD-046-*.test.tsx`)*

## Edge cases
- Empty: no reports or no results: the states of STORY-028, in the place of the results, drawn once as in AC6.
- Error: AC5, AC7. "Try again" on one part does not move the parts above it.
- Offline: "Emergency card" opens the saved copy (STORY-051); the results show their "Needs a connection" state in their place.
- Permissions: a part that a role may not use is left out, and the next one moves up before anything is drawn, never afterwards.
- Older user (Calm, 200% text, 320x640): the same order; "Loading results..." is read once by a screen reader.
- Doctor: Home is not shown to a doctor. "Show Doctor" is v1.1 (S6-B1); its place is already named here.

## Notes for the builders
- **Protected tests.** `STORY-093.home-slots` (web and Android) expects "Settings" and "Sign out" on Home, and many Android flows open Settings from Home. These fail by design; the qa-lead writes the amendments.
- PR #155 already has the held-back banner and the room of the person button; AC5 and AC9 then only need their tests here. Its kept room for "Add a report" (`UploadSpace`) goes from Home once AC6 is built.

## Out of scope
The grouped look of Settings and More (STORY-105); building "Show Doctor"; other screens than Home (rule 11 holds there for new work, in the story of that screen).
