# Design review: values to check (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/value-review.md` and `docs/design/web/value-review.md`, against REQ-008, REQ-010, REQ-015 and REQ-028, DOCUMENT_PIPELINE section 9.3,
STORY-013, 014, 015 and 019, and DISCOVERY_SUMMARY D5 and D6.

## Verdict: CHANGES NEEDED (1 blocking, 6 non-blocking)

## Walkthrough: a 70-year-old checking values (Android, Calm)
1. Home card "3 values to check", then "Check them". VR-1 "3 values to check in 1 report", "Start checking".
2. VR-2 "Value 1 of 3": a picture of the row from her paper, "LDL cholesterol 142 mg/dL", "High", "Report range 150 to 199 mg/dL", the "Unverified" chip, and the question "Does this match the paper?".
3. Two big buttons: "Correct" and "Change". The paper says 124, not 142. She wants to correct the mistake, so she taps **"Correct"**, the word that means "fix" in everyday English. The wrong value 142 is now confirmed and charted as solid. **She has failed, and wrong health data is now marked as checked (finding 1).**
4. If she had tapped "Change", the VR-3 sheet with "Type what is printed on your paper" works well.

## Findings

### Blocking
1. **Both platforms, VR-2 main button label "Correct".** "Correct" is ambiguous: as a verb it means "fix this", as an adjective "this is right". It sits next to "Change", and the screen asks a yes/no question ("Does this match the paper?"). A first-time user who sees a wrong value is likely to press "Correct" to fix it, which confirms the wrong value. The answers must say what they do and match the question, for example "Yes, it matches" (main) and "No, change it" (outlined), with the snackbar "Marked as matching. Undo". The same applies to "Mark as correct" on DF-3 rows (for example "Matches the paper") and to every `m.review.check.correct` use, including the Calm 64 dp buttons. Hurts: the 70-year-old, and anyone reading the charts later, including the doctor.

### Non-blocking
2. **Both platforms, VR-2.** The "Unverified" chip appears on values that are still in the queue (`pending`), while "Unverified" is also the charted state of `auto_accepted` values. That is consistent with the glossary ("no person has confirmed it yet"), so it is acceptable. Do not add a third word.
3. **Web, VR-2 at 1280.** Whole page left, values right, row framed by a 4 px primary outline plus the label "Row for LDL cholesterol". Approved. I approve the skip link "Skip to the buttons" (W proposal).
4. **Web, cross-device review (DISCOVERY_SUMMARY D5).** The fallback "Review these values on the Android app" with VR-1 empty on the web is workable. Show that line on VR-1 and on the Home card, so a web user does not see a count they cannot act on.
5. **Both platforms, VR-4.** A test-name picker with search, and manual entry saved as confirmed. Approved. Consider showing "You typed this" on DF-3 for `manual` values so a doctor can tell typed values from read ones (origin is stored).
6. **Both platforms, D3 (High/Low without a printed flag).** The rule (printed flag, else the printed range, else "No range on report") is workable. The icon and colour for "No range on report" are undefined in the tokens (see tokens-and-navigation, finding 1).
7. **Both platforms, D2 "Mark all as correct".** It is rightly not designed for the MVP. If it is added later, finding 1's wording applies.

## Consistency check
The IDs, copy, keys and focus order match. The web uses a dialog for VR-3, a `select` for units and a combobox for test names, all justified. AI chip wording is the same on both. In Calm, the web keeps one column at 1280, which I approve.

## Accessibility check
The crop has a text alternative ("Row from the paper: <raw text>"), zoom has buttons, there are no swipe-to-confirm gestures, the snackbar lasts 15 s with assistive technology, status uses the full triple, and the focus order is set. Pass.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier finding 1 resolved)

- **Finding 1 ("Correct"): resolved.** On both platforms and in Calm, the VR-2 answers are now "Yes, it matches" (main) and "No, change it" (outlined). The snackbar reads "Marked as matching. Undo". DF-3 rows read "Matches the paper" instead of "Mark as correct". Offline, permission and focus-order text is updated throughout. Re-walk: the 70-year-old sees 142 where her paper says 124, reads "Does this match the paper?", and taps "No, change it". Pass.
- Note: the keys `m.review.check.correct` and `.change` keep their names while the English changes. That is acceptable; translators work from the English and the context note.
- Findings 2 to 7 stand as non-blocking (finding 6, "No range on report", is resolved by the tokens; see tokens-and-navigation).
