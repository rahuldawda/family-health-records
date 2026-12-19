# Design review: emergency card (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/emergency-card.md` and `docs/design/web/emergency-card.md`, against REQ-019 and REQ-030, CONSENT.md C7,
STORY-050 and 051, and DISCOVERY_SUMMARY D7.

## Verdict: APPROVE (0 blocking, 6 non-blocking)

## Walkthrough: a 70-year-old in a hurry, offline (Android, Calm)
1. Home: a large "Emergency card" button. Tap 1.
2. EC-1: her own name first, marked "(you)". Tap 2. (If she is the only person she can reach, tap 1 opens the card directly.)
3. EC-2: "Last updated 19 Dec 2026", blood group "O+" in large type, then Allergies, Conditions and Medicines one per line, then the emergency contact with a 64 dp "Call Ravi" button. Offline it opens from the saved copy. Two taps, which meets REQ-019.
4. She taps "Call Ravi" and the dialler opens with the number. She presses dial.
Passes.

## Findings (all non-blocking)
1. **Both platforms, Calm, own card editing.** Calm has no edit control "for anyone", so a parent in Calm cannot update her own allergies without switching to Standard. This matches STORY-050's edge case, and the Calm empty-state copy tells her what to do. Acceptable; check it with the owner after the first family use.
2. **Both platforms, EC-2 empty fields.** "Not recorded", never "No allergies". Approved; this matters clinically.
3. **Mobile, D1 (offline scope, DISCOVERY_SUMMARY D7).** "Own person, plus the managed persons of a caregiver" is drawn through "Available when online" for everyone else. Both options are workable with the copy as drawn.
4. **Web, EC-4 variant copy.** The C7 sentences are rewritten for the web ("Anyone who is signed in to this family can open it. It is kept online"). Correct, because the mobile sentences are not true on the web. The wording goes to compliance-reviewer, as the spec says.
5. **Web, the skip link "Skip to the call button".** Approved: the call is the urgent action, and the reading order stays blood group first.
6. **Both platforms, "Medicines" on the card.** These are typed text, not linked to prescriptions (STORY-050 scope). The visit summary also reads from it. When SC-2 Medicines is built (DISCOVERY_SUMMARY D16), make sure the card and the medicines list do not contradict each other, or say on the card which one it shows.

## Consistency check
The order (blood group, allergies, conditions, medicines, contact), copy, keys and the "never partial data" rule are the same on both platforms. The web explains the offline difference in plain words. The `tel:` link is always shown together with the number as text.

## Accessibility check
Each section is a heading plus content, nothing relies on colour (allergies are not red), the Call label includes the name and relationship, the phone number is text, and the layout stacks at 200%. Pass.
