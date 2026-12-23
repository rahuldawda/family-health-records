# S5-A8 report-date rule for Indian lab reports (A-Q12)

Author: clinical-data-specialist. Date: 22 Dec 2026. Code reviewed: `packages/core/src/extraction/metadata.ts` (`suggestReportDate`, `findDates`, `tierOf`) and `suggest-data.json` `dateLabels`, at commit 0e83634 of `feat/s5-a8-suggestions`. STORY-008, STORY-011.

## Verdict
Confirm the rule's five parts. Correct two label problems in `suggest-data.json` / `tierOf` (below), which I reproduced by running `suggestReportDate` on small inputs with today = 2026-12-22.

| Part | Verdict | Why |
|---|---|---|
| Collection date first | Confirm | A value belongs to the day the sample was taken, and Trends plots by that day. Reports print it as Sample Collected / Collected On / Sample Date; all are in the list. |
| Else the reporting date | Confirm | Reporting is the next-nearest date and is never earlier than collection, so a trend can drift late by days, not backwards. |
| Printing-only or unlabelled gives no date | Confirm | Precision before recall: an empty field costs a typed date, a wrong one is accepted by a hurried user. |
| Future date gives no date | Confirm | A future date on a lab report is a misread or a "next due" date. Note the code then falls through to the other tier (a future collection date gives the reporting date). That is fine because reporting is never earlier than collection and the user confirms. |
| Two-digit years not read | Confirm for now | "09/12/26" is ambiguous (dd/mm/yy or yy/mm/dd); returning null is safe. It is a recall loss only. I could not verify how common dd/mm/yy is on real Indian reports (no real reports used; the synthetic fixtures all print dd-mm-yyyy). If real-report testing shows it is common, allow dd/mm/yy only when it follows a collection or reporting label, the year is 2000 to 2099 and the result is not in the future. Not now. |
| Day-first numbers (05/03/2019 is 5 March) | Confirm | Indian reports are day-first. The fixtures (fx01 to fx38) all print dd-mm-yyyy. Mixed month-name forms ("9 Dec 2026") are read. |

## Corrections needed (reproduced)
Input and result, today 2026-12-22:
1. `Printed Date: 20-12-2026` / `Report Date: 10-12-2026` gives **2026-12-20** (should be 2026-12-10). "Printed Date" is not in the printing labels (only "printed", "printed on", "print date", "date printed"...), and the bare reporting label "date" matches the word at the end. Same class: "Download Date", "Generated Date", "Reg. Date", "Registration Date", "Received Date", "Booking Date".
2. `Next Due Date: 01-12-2026` and `Expiry Date: 01-12-2026` give **2026-12-01** (should be null). Same cause: "date" at the end of any label.
3. `Received Date: 09-12-2026` alone gives 2026-12-09 (should be null: the lab receipt date is not a collection or reporting date).

Fix (for doc-proc; I did not edit code, the worktree is read only):
- Bare `date` and `dated` count as reporting only when they are the whole label: at the start of the line or right after a column break or a "|" separator, not after another word. Equivalent: make "date" the one label that requires `(?:^|\|)\s*` before it.
- Add an ignore tier `other` tested first (like printing) with these labels, so a date after them is never used: printed date, print date, printing date, download date, downloaded date, generated date, registered on, registered date, registration date, reg. date, reg date, received on, received date, sample received, booking date, booked on, order date, ordered on, next due date, due date, next appointment, follow up date, follow-up date, expiry date, valid till, valid until, date of birth, dob, admitted, admission date, date of admission. "Date of birth" and DOB are already safe today only because the label must end at the colon; keep a test for them.
- Keep "approved on", "authorised on", "verified on" out of the reporting list for now: I cannot verify they mean the report date on real Indian reports. They give null today, which is safe.

## Not verified
- No real report was read (private fixtures are not used here). The label vocabulary above comes from the specialist's knowledge of common report headers and from the synthetic fixtures (`Sample Date`, `Report Date`, `Sample Collected`, `Reported`, `Date`, `Admitted`/`Discharged`), not from an external source. I did not find a published standard for date labels on Indian lab reports.
- Multi-page and package reports can print several collection dates (one per test group). The code takes the first collection date in reading order. This is a suggestion the user confirms; keeping it is reasonable. Real-report check recommended.
- fx38 is the only fixture with three dates; fx01 to fx37 print Sample Date and Report Date as the same day, so they do not exercise the order. Suggested extra fixture or unit cases: the three corrections above, "Collected On 09/12/26" (null), "Sample Collected: 09.12.2026" (read), a future collection date with a past reporting date.

## Suggested unit tests (STORY-011 in the test name)
`Printed Date` before `Report Date` gives the report date; `Next Due Date` alone gives null; `Expiry Date` alone gives null; `Received Date` alone gives null; `Registered On` plus `Reported On` gives the reported date; `Date of Birth` plus `Date` gives the `Date` value.
