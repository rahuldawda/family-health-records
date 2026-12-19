# Design review: visit summary (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/visit-summary.md` and `docs/design/web/visit-summary.md`, against REQ-018, tokens section 8 (print), STORY-031 and 032.

## Verdict: APPROVE (0 blocking, 6 non-blocking)

## Walkthrough
- **The caregiver (Standard, web)** opens Home, the "Visit summary" row. At 1280 an A4 sheet preview shows exactly what will print. "Print", the browser dialog, A4. One page, black on white, with status shown by shape and word. Passes.
- **A 70-year-old (Calm, Android)** scrolls to the end of Home and taps "Print visit summary". VS-1 shows large sections and one big "Print" button. The Android print dialog opens with A4 preset. Most parents have no printer, so the dialog will default to "Save as PDF"; after that she does not know where the file went, and sending it is not offered. She completes the task we designed, but probably not the outcome she wanted. Acceptable, because the caregiver usually prints (finding 2).
- **The doctor** reads the paper: name, age, allergies, medicines in 1-0-1 form, out of range with ranges, key trends as small tables. Legible. Passes.

## Findings (all non-blocking)
1. **Both platforms, print footer at 9 pt.** The footer holds the disclaimer "Not a medical device; consult a doctor." Tokens section 8 says "body at least 11 pt", and the 9 pt footer is a proposal (mobile D2). The disclaimer is a required safety statement and must not be the smallest text on the sheet. My ruling: the disclaimer prints at 11 pt; "Made on <date>" may be 9 pt. If one page cannot hold that, lower the configured maximums, not the type size (the spec's own rule).
2. **Android, after "Print" when saved as PDF.** Nothing tells the person where the PDF went. Add a line after the print dialog closes, or note it as known behaviour of the system dialog. Sharing is out of the PRD, so do not add it.
3. **Both platforms, Calm entry is a text link at the very end of Home.** It is discoverable enough for a secondary task. Keep it at least a 48 dp target with the full words "Print visit summary".
4. **Web, the tip about the browser's headers and footers.** It is needed because the URL could print. It must be tested in Chrome, Edge and Firefox, as the spec says. Approved.
5. **Web, T-3 print tokens.** Approved, with finding 1 applied (`print.type.footer` 9 pt for the date line only; the disclaimer uses `print.type.body`).
6. **Both platforms, D3 (no print in Doctor Mode).** Agreed; it matches STORY-030 AC-2. The browser's own print still works on the web, which is acceptable.

## Consistency check
The same model, order, trimming ("and N more in the app") and words on both platforms, and one print stylesheet. The web's two "Print" buttons at 360 and 768 share one accessible name. Status prints as shape plus word in both.

## Accessibility check
On screen, sections are headings, tables have header cells, the small line drawing has a table alternative, and status is icon plus word. The print is independent of system font scale and passes greyscale by design. Pass.
