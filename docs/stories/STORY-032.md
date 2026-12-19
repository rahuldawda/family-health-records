# STORY-032: Print the visit summary on one A4 page

- Requirements: REQ-018 (printable, one page)
- Platforms: Android app (system print), web app (browser print)
- Role: caregiver printing at home or sharing the PDF to a print shop
- Goal: a clean, legible single A4 page
- Reason: the doctor or clinic file needs paper that is easy to read

## Acceptance criteria
"Done when" (PRD): **Prints legibly on A4.** (Numeric proxy pending Q14.)

| ID | Level | Given / When / Then | Planned test |
| --- | --- | --- | --- |
| AC-1 | UI-web | Given seeded data at the configured maximum section sizes (STORY-031 AC-7), When the visit summary is printed to PDF (Playwright `page.pdf`, format A4), Then the PDF has exactly 1 page | `e2e/web/STORY-032-visit-summary-print.spec.ts` |
| AC-2 | UI-web | Given the printed PDF, When its text is extracted, Then every section heading and every value from the summary model is present (nothing clipped) and the smallest font size is at least the print minimum in `docs/design/tokens.md` (pending Q14) | `e2e/web/STORY-032-visit-summary-print.spec.ts` |
| AC-3 | integration | Given the Android print path, When the summary HTML is rendered to PDF on device, Then the PDF has 1 page of A4 size (595 x 842 pt, +/- 1 pt) and the same text as the model | `apps/mobile/test/STORY-032.print-a4.test.ts` |
| AC-4 | UI-web | Given the print stylesheet, When printed, Then navigation, buttons and colours that carry meaning are replaced by words ("High"/"Low"), so the page is legible in black and white | `e2e/web/STORY-032-visit-summary-print.spec.ts` |
| AC-5 | UI-mobile | Given the user taps "Print visit summary", When the system print dialog appears, Then the paper size is preset to A4 | `e2e/mobile/STORY-032-visit-summary-print.yaml` |
| AC-6 | unit | Given the summary is produced, When saved for printing, Then the file is not left in shared/public storage after printing (temporary file deleted) | `apps/mobile/test/STORY-032.print-a4.test.ts` |

## Edge cases
- Empty: still one page with "None recorded".
- Error: no printer or print cancelled - nothing changes; user returns to the app.
- Offline: printing to PDF works offline for cached data.
- Permissions: all roles (read-only output).
- Older user in Calm Mode: one large "Print" button.
- Doctor: page readable without colour (AC-4).
- Privacy: the printed page carries no QR code or link (doctor share link is REQ-103, v1.1).

## Out of scope
Letter paper size; sharing the PDF by message (sending on the user's behalf is not in the PRD).
