# STORY-114: Correct a value that is already in the charts

- **Role:** a caregiver who sees "1820" where the paper says "182"; an older parent who spots a wrong number.
- **Goal:** put a value right at any time, also one the app was sure of, while seeing the page it came from.
- **Reason:** OD-037, owner, 23 Dec 2026: "People should be able to correct values if they notice an error despite the app's high confidence in having read the right value. So editing capability should be there."
- **Linked:** OD-039, OD-037, OD-036; `docs/design/contracts/CORRECTIONS.md` (VC-1, VC-2, the reason step); REQ-008, REQ-023, REQ-026; STORY-113 (reason and history), 014 (the check screen), 015 ("See on report", AC2, 3 and 7, comes with the same page view), 026, 028, 059 (edit controls), 084.
- **Slice:** 5, after STORY-113 and S5-A11 (PR #125), whose picture of the row, unit check and "Change this value" form it reuses. Needs two parts of S5-B10 first: the list of values in a report (DF-3) and the page view (DF-4). **Release:** v1, web and Android.
- **Size:** one PR (shared logic in `packages/core`, one screen on each app, and one small database change for AC11; the one for AC14 comes with STORY-014 AC-9). If it grows too big, web first and Android second, with the same criteria.

The words on the screens are in the contract. The screens say "value".

## Acceptance criteria
Tests: core = `packages/core/test/STORY-114.correct-value.test.ts` (unit); web = `apps/web/test/STORY-114.correct-value.test.tsx`; Android = `apps/mobile/test/STORY-114.correct-value.test.tsx`; flows = `e2e/web/STORY-114-correct-value.spec.ts` and `e2e/mobile/STORY-114-correct-value.yaml`.
1. **Where it starts. Given** a person who may edit, **when** they open the details of a chart point, its row in "Show as list", or a value in a report's list, **then** the button to correct it is there, both for a value marked "Unverified" and for a confirmed one. It opens the page of that value, with "Correct this value". In v1 no word on the button or the page speaks of deleting, Trash or a list of changes (OD-039); the words are in the contract. *(web, Android)*
2. **The paper next to it. Given** the correct screen, **then** it shows the picture of the row on the stored page, with "Bigger", "Smaller" and the whole page, and beside or under it the test name, date, value, unit and range as they are now. *(web, Android; flows)*
3. **What can be corrected.** Value, unit and test (team lead, 23 Dec 2026). The fields start with the current content. The range printed on the report is shown and cannot be changed. *(web, Android)*
4. **Checks before saving. Given** no number, or a unit that does not fit the test (STORY-014 AC8), **then** nothing is sent and the message stands next to the field. **Given** nothing was changed, **then** nothing is sent and the screen says so. *(core)*
5. **The reason. Given** a changed value and no reason, **when** the person taps "Save", **then** nothing is sent, the screen asks for a reason, and what they typed stays (STORY-113 R1). No reason is chosen in advance; "Something else" asks for a few words. *(core; web, Android)*
6. **It shows at once. Given** a saved correction, **then** without reloading, the chart, the latest value, the Home summary and the report's list show the new value, the status is worked out from it (AC14), "Unverified" is gone and "Corrected" is shown. There is no "Undo" after a correction: the person corrects again, with a reason (team lead, 23 Dec 2026). *(core; flows)*
7. **Two people at once. Given** someone else changed the same reading after it was opened, **when** the person saves, **then** nothing is overwritten, the screen shows the value as it is now, and what they typed stays so that they can save it again or leave. *(core; web, Android)*
8. **Who sees the button. Given** each role, **then** the button is there for the owner and a caregiver on any person and for a member on their own profile, and absent for a member on someone else and for a viewer. **Given** the role changed in the meantime, **then** the save is refused with "You can't change this person's records" and the button goes. *(web, Android: `STORY-059.edit-controls.test.tsx` in both apps)*
9. **Save fails. Given** an error or a lost connection, **then** what was typed stays and "Try again" is offered. **Given** the first try had reached the server, **then** trying again shows the value as saved and makes no second history entry. *(core)*
10. **No picture. Given** the page cannot be loaded, **then** the screen says so, offers "Try again" and "Check against your paper", and correcting is still possible. *(web, Android)*
11. **The report is gone. Given** a value marked "Source deleted", **then** it can still be corrected; the screen says that the report was deleted and shows no picture and no page link (team lead, 23 Dec 2026; the database refuses it today). *(pgTAP: `backend/supabase/tests/STORY-114_source_deleted.test.sql`; web, Android)*
12. **Easy to use. Given** 320x640 with 200% text, and Calm, **then** every field, the reason and "Save" can be reached, nothing is cut off, and buttons are at least 48 dp (64 dp in Calm). A screen reader hears each label and error. *(web, Android; flows)*
13. **No traces. Given** a correction, **then** the value and the reason are in no address, log, error report or browser storage. *(core; web flow)*
14. **No High or Low from the wrong number. Given** a value whose number is corrected, **then** the High or Low mark that was read with the wrong number is dropped. The status is worked out from the number as printed against the range as printed, in the printed unit; without a range it says "No range on report". **Given** only the unit or the test is corrected, **then** mark, range and status stay. The rule and its eight cases are in STORY-014, "High or Low after a change"; every case is run through this story's save too, and correcting back to the old number does not bring the mark back. *(pgTAP: `backend/supabase/tests/STORY-114_flag_after_correction.test.sql`; core)*

## Edge cases
- Empty: a report without values has nothing to correct. A test the app missed cannot be typed in here (see Out of scope).
- Offline: the value can be read; "Correct" says "Needs a connection".
- Permissions: AC8. "See on report" is for everyone who can see the person (STORY-015 AC-7). A child or an adult managed by the family follows the same matrix.
- (v1.1, with STORY-081) Report moved to Trash while the screen is open: the save is refused and the screen says why; AC11 then applies.
- Back with unsaved text: nothing is saved and nothing changes.
- Older user (Calm): the same screen, one thing below the other; correcting is not hidden in Standard only, because "Change this value" is in Calm too.
- Doctor: no "Correct" in Doctor Mode (v1.1); S6-B1 checks it.

## Out of scope
Deleting (STORY-115, STORY-081, v1.1); looking up old values and reasons (STORY-116, v1.1; they are stored from the start, STORY-113); changing the printed range (see Follow-up); adding a test result by hand; correcting several values at once; moving a report to another person.

## Follow-up, not in v1
**A misread range cannot be put right.** If the app misread the printed range, or its High or Low mark, a right value can be shown as out of range, or a wrong one as in range, also after the number was corrected. In v1 the person can do nothing about it; from v1.1 they can delete the reading (STORY-115). The team lead decided that the range is not editable in v1 (23 Dec 2026); a later story should open the range and the mark.

## Question for the team lead
- **OD039-Q2 Does AC11 stay in v1?** In v1 the app cannot delete a report, so "Source deleted" appears only after the administrator removed one. A) stay: the administrator's removal is the only way out in v1, and the value then stays in the chart. B) v1.1 with STORY-081, and STORY-084 AC2 with it. Written as A. Recommendation: A if compliance's text sends people to the administrator, else B.

## Question for the owner (through the team lead)
- **After the number was corrected, and the report prints High or Low but no range: what should the app show?** Built now: nothing but "No range on report" (clinical ruling, 23 Dec 2026). The other choice is to ask "Does the paper mark this High or Low?" while correcting, which needs a design and a later story.

Closed on 23 Dec 2026 by the team lead: CD-Q7 (value, unit and test), CD-Q8 (yes, also when the report is gone) and CD-Q10 (yes: "See on report" is in v1 for everyone who can see the person, while the report exists). CD-Q9 (a report's date) is with the owner: STORY-119.
