# Rulings: Reports re-check (S5-B9) and "All done." (S5-A11)

Design-manager, 23 Dec 2026.

## 1. PR #113 re-check @ da34c249: CHANGES REQUESTED
Checked in the code (Android) and in Chromium (web, 320 to 1280 px, 100, 130 and 200% text, both looks). Nothing was run on an Android device.

Fixed: in Calm, "Go to year" and Back scroll the list, also at large text. Back stops below the year heading at its measured height. The status bar inset is outside the list.

Two findings remain, both Medium. The rest is Low and can wait.

1. **Android, both looks: "Go to year" does not scroll when the year is not loaded yet.** `apps/mobile/src/reports/ReportsTab.tsx:93-100`. The list loads 50 reports at a time. For an older year, the new groups and the focus arrive together, and the scroll runs before the new heading has a position. The sheet closes and the list stays where it was. Hurts anyone with more than 50 reports, who needs this button most. Shown with the test renderer of `STORY-025.reports-scroll.test.tsx` (0 scrolls, both looks), not on a device; the web is correct.
   Fix: keep the chosen year until its heading is laid out, then scroll and focus once, as Back does (`tryBack`). Add that case to the test.
2. **Standard, web and Android: the four-tab bar splits its words.** Web `styles.css`, `.appnav-item`; Android `kit.tsx`, `TabBar`. On the web at 320 px "Report/s" splits at normal text size (68 px of room, 69 px needed). At 360 px it splits from 130% text, and all four words split at 200%. On Android the same is expected from about 140% font at 320 dp and about 160% at 360 dp (estimated from letter widths, not run). It comes with the fourth tab, so it belongs to this PR. Calm is correct at every size.
   Fix: the rule now in `NAVIGATION.md` section 4.

## 2. PR #125, "All done." for the wrong person: option A, with two additions
**A. The address names a value that is not this person's (web).** When the list has loaded, and the value id in the address is neither among the chosen person's values (waiting, confirmed or rejected) nor seen in this visit: go to Home and replace the address, so Back does not return to it.
- The same for every such id: another person's, one that does not exist, or one the reader may not see. No message, no log of the id, no request to find out whose it is. The reader cannot tell the cases apart.
- Also when the chosen person has values waiting. Otherwise the reader could start checking the wrong person's values.
- Until the list has loaded, only "Loading values to check..." shows. A failed or offline load keeps its own message and does not redirect.
- Focus goes to the Home title. The chosen person does not change. Same in Standard and Calm.
- B is refused: a sentence about the value would hint that it exists. C is refused: an address must not change whose records show.
- Android has no address, so A does not apply there.

**D as well, on web and Android: the done state says for whom.** Show `review-person`, "For {{name}}" (`review.person`), above the done state, by the same rule as above the list.

**The done state says only what is true (web and Android, both looks).** "Confirmed" and "rejected" are counted over this person's loaded values. `queue.counts.checked` cannot be used: it counts only reports that still have waiting values.

| Case (nothing waits) | Title | Line | Buttons |
|---|---|---|---|
| Own person, at least one confirmed | All done. | Your checked values are on your charts. (as today) | See Trends (filled), Done |
| Another person, at least one confirmed | All done. | {{name}}'s checked values are on the charts. (`review.done.lineOther`) | See Trends (filled), Done |
| None confirmed, but one was rejected or answered in this visit | All done. | none | See Trends (filled), Done |
| None confirmed, none rejected, none answered | No values to check. (`review.done.none`, no tick icon) | none | See Trends (filled), Done |

Ids do not change (`review-done`, `review-see-trends`, `review-done-close`). The STORY-014 checks I read should still hold, because they use the owner's own person; the developer confirms by running them. New tests: another person's id and an unknown id both go to Home with the same result; a person with no values never sees "All done.".

### For `docs/design/contracts/S5-A11.md` (only on the branch of #125)
Section 2, row "Done": replace the copy and notes with:

> `review-person` above it, by the same rule as above the list. Title, line and buttons by case: the table in `docs/design/reviews/s5-b9-a11-rulings.md`, part 2. Shown when nothing waits. Rejected rows are not mentioned. Web: an address with a value id that is not among this person's values and was not seen in this visit goes to Home (address replaced, no message).

## 3. Calm Home when values wait and none is checked
**Acceptable on `main` between the two merges. #114 does not have to merge first.** Nothing untrue is shown, and the Trends tab says the values wait and has "Check them".

**Not acceptable in a build a family member gets.** Home must say it, so #114 has to be in before the first v1 deploy or APK.

The PR that merges second must check on Calm and Standard Home: with values waiting and none checked, the `summary-waiting` panel shows with "Check them", and exactly one of the panel, the cards and "No results yet" shows.

**Fix in #125 (Medium, from the code).** `ReviewCard` keeps the previous person's counts (`counts0`). Go from A to B and back to A: A's counts are cached, so nothing is read again, the kept counts are B's, and A's card disappears. Use the cached counts of the current person when the kept ones are for someone else. Check web and Android.

## 4. A checked value that Trends cannot draw
A value with no known test, number or unit is left out of Trends, also after a person checks it. The sentences for the report screen, the Saved page and the done state of Values to check are in `docs/design/contracts/S5-A12.md`, rule 8 and sections 2, 3 and 5. The done-state table in part 2 follows it: `review.done.lineSome` replaces the line when it applies.
