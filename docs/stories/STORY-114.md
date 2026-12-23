# STORY-114: Correct a value that is already in the charts

- **Role:** a caregiver who sees "1820" where the paper says "182"; an older parent who spots a wrong number.
- **Goal:** put a value right at any time, also one the app was sure of, while seeing the page it came from.
- **Reason:** OD-037, owner, 23 Dec 2026: "People should be able to correct values if they notice an error despite the app's high confidence in having read the right value. So editing capability should be there."
- **Linked:** OD-037, OD-036; REQ-008, REQ-023, REQ-026; STORY-113 (reason and history), 014 (the check screen), 015, 026, 028, 059 (edit controls), 084.
- **Slice:** 5, after STORY-113 and S5-A11 (PR #125), whose picture of the row, unit check and "Change this value" form it reuses. Takes the edit controls for readings and the page view from S5-B10. **Release:** v1, web and Android.
- **Size:** one PR (shared logic in `packages/core`, one screen on each app). If it grows too big, web first and Android second, with the same criteria.

Button and label words below are examples; design decides them.

## Acceptance criteria
Tests: core = `packages/core/test/STORY-114.correct-value.test.ts` (unit); web = `apps/web/test/STORY-114.correct-value.test.tsx`; Android = `apps/mobile/test/STORY-114.correct-value.test.tsx`; flows = `e2e/web/STORY-114-correct-value.spec.ts` and `e2e/mobile/STORY-114-correct-value.yaml`.
1. **Where it starts. Given** a person who may edit, **when** they open the details of a chart point or a value in a report's list, **then** "Correct this value" is there, both for a value marked "Unverified" and for a confirmed one. *(web, Android)*
2. **The paper next to it. Given** the correct screen, **then** it shows the picture of the row on the stored page, with "Bigger", "Smaller" and the whole page, and beside or under it the test name, date, value, unit and range as they are now. *(web, Android; flows)*
3. **What can be corrected.** Value, unit and test name (**open, CD-Q7: this line**). The fields start with the current content. *(web, Android)*
4. **Checks before saving. Given** no number, or a unit that does not fit the test (STORY-014 AC8), **then** nothing is sent and the message stands next to the field. **Given** nothing was changed, **then** nothing is sent and the screen says so. *(core)*
5. **The reason. Given** a changed value and no reason, **when** the person taps "Save", **then** nothing is sent, the screen asks for the reason, and what they typed stays (STORY-113 R1). *(core; web, Android)*
6. **It shows at once. Given** a saved correction, **then** without reloading, the chart, the latest value, the Home summary and the report's list show the new value, "High", "Low" or "In range" is worked out from it, and "Unverified" is gone. *(core; flows)*
7. **Two people at once. Given** someone else changed the same reading after it was opened, **when** the person saves, **then** nothing is overwritten, the screen shows the value as it is now, and what they typed stays so that they can save it again or leave. *(core; web, Android)*
8. **Who sees the button. Given** each role, **then** the button is there for the owner and a caregiver on any person and for a member on their own profile, and absent for a member on someone else and for a viewer. **Given** the role changed in the meantime, **then** the save is refused with "You can't change this person's records" and the button goes. *(web, Android: `STORY-059.edit-controls.test.tsx` in both apps)*
9. **Save fails. Given** an error or a lost connection, **then** what was typed stays and "Try again" is offered. **Given** the first try had reached the server, **then** trying again shows the value as saved and makes no second history entry. *(core)*
10. **No picture. Given** the page cannot be loaded, **then** the screen says so, offers "Try again" and "Check against your paper", and correcting is still possible. *(web, Android)*
11. **The report is gone. Given** a value marked "Source deleted", **then** it can still be corrected; the screen says that the report was deleted and shows no picture and no page link (**open, CD-Q8: this line**). *(pgTAP: `backend/supabase/tests/STORY-114_source_deleted.test.sql`; web, Android)*
12. **Easy to use. Given** 320x640 with 200% text, and Calm, **then** every field, the reason and "Save" can be reached, nothing is cut off, and buttons are at least 48 dp (64 dp in Calm). A screen reader hears each label and error. *(web, Android; flows)*
13. **No traces. Given** a correction, **then** the value and the reason are in no address, log, error report or browser storage. *(core; web flow)*

## Edge cases
- Empty: a report without values has nothing to correct. A test the app missed cannot be typed in here (see Out of scope).
- Offline: the value can be read; "Correct" says "Needs a connection".
- Permissions: AC8. A child or an adult managed by the family follows the same matrix.
- Report moved to Trash while the screen is open: the save is refused and the screen says why; AC11 then applies.
- Back with unsaved text: nothing is saved and nothing changes.
- Older user (Calm): the same screen, one thing below the other; correcting is not hidden in Standard only, because "Change this value" is in Calm too.
- Doctor: no "Correct" in Doctor Mode (v1.1); S6-B1 checks it.

## Out of scope
Deleting (STORY-115, STORY-081); looking up old values (STORY-116); adding a test result by hand; correcting several values at once; moving a report to another person.

## Questions for the team lead
- **CD-Q7 What can be corrected besides the value?** A) value, unit and test name, which the database allows today. B) also the range printed on the report and its High or Low mark. For S5-A11 you chose "no range fields" (22 Dec, contract question 4), before OD-037. If the app misread the range or the mark, the value keeps a wrong "High" or "Low" that nobody can put right, also after correcting the number. Recommendation: B; STORY-113's migration would then open these columns for this change only.
- **CD-Q8 Can a value be corrected or deleted when its report is gone?** The owner says "at any point"; today the database refuses it (S5-A10). A) yes, both. B) delete only. C) no. Changes AC11 and STORY-115 AC8. Recommendation: A; otherwise a wrong value stays in the charts for good once its report is deleted.
- **CD-Q9 Are report details (date, type, lab, doctor) editable in v1?** The owner names values, readings and reports. A wrong report date puts right values at the wrong place in the chart. A) no; S5-B10 keeps them for v1.1 (STORY-008 AC4, DF-5). B) the date only. C) all four. Recommendation: B, with a reason as in STORY-113, as its own small PR. I have not written it: it needs your or the owner's yes.
- **CD-Q10 Does "See on report" (STORY-015 AC2, 3) come to v1 too?** It is the same page view as AC2, but read-only and for everyone, viewers included. A) yes, in this PR. B) no; only people who may edit see the page, from the correct screen. Recommendation: A: people can only "notice an error" when they can compare with the page. Until you decide, the tables keep it in v1.1.
