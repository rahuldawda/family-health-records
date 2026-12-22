# Flow: visit summary (one A4 page)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md` section 8 (Print: A4, black on white regardless of theme, body at least 11 pt, status shown with icon and word not colour, tested in greyscale). Key prefix `m.visit.*`.

Purpose: a person prints or saves a one-page summary the doctor can read without the app.

Stories: STORY-031 (content), STORY-032 (print one A4 page), STORY-028 (data), STORY-084 (source deleted label), STORY-052/053 (medicines in Indian dosing), STORY-090 (disclaimer).

## Screens

| ID | Title | One main action |
|---|---|---|
| VS-1 | Visit summary | Print |
| (system) | Android print dialog | paper size preset to A4 |

### Entry
Home (standard: row "Visit summary"; Calm: text link "Print visit summary" at the end of Home), and the person page FS-5. Not inside Doctor Mode (print is a share-like action and Doctor Mode has no share control, STORY-030 AC-2). Opens for the person currently shown.

### VS-1 Visit summary (level 2)
The screen shows what will be printed, as plain sections in the app's type (not a scaled page picture, so it stays readable), in the printed order (STORY-031 AC-1):
1. "Who": name, date of birth or age, sex only if stored (identifier list pending Q15); no invented fields.
2. "Allergies": the emergency card's list, or "None recorded" (never "No allergies").
3. "Medicines": each as recorded with Indian dosing, e.g. "Metformin 500 mg, 1-0-1, after food". Empty: "None recorded". Source is typed text on the card or the medicines list (pending Q15).
4. "Out of range": latest chart-eligible values that are High or Low: test, value and unit, date, report range, status icon plus word. Unverified and Source deleted words where they apply. Pending values excluded. Empty: "None recorded".
5. "Key trends": per key test, the last N values with dates as a small table, and a small line drawing with the same values in text beside it (N and the key list come from config, pending Q14).
6. Footer: "Made on 19 Dec 2026" and the disclaimer the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`) (printed at `print.type.body`, 11 pt; only the "Made on" date may be `print.type.footer`, 9 pt)
If there is more than fits one page, the most recent are kept and a line "and 4 more in the app" is added; the screen shows the same trimming so the preview equals the print (STORY-031 AC-7).
Main button "Print" (filled, pinned, 56 dp; Calm 64 dp, label the same). It opens the Android print dialog with paper size A4 preset (STORY-032 AC-5). The temporary file is deleted after printing (STORY-032 AC-6). After the print dialog closes a line appears "If you saved a PDF, it is where you chose in the print window." Cancelling the dialog changes nothing. No QR code or link on the page (STORY-032 edge). Sending the PDF by message is not offered (not in the PRD).

### Print page layout (A4 portrait, black on white; the web print stylesheet is the same)
Margins 15 mm. Text: body at least 11 pt; section headings 14 pt bold; person name 18 pt bold; no colour carries meaning: status is the icon shape (arrow up, arrow down, tick, question mark, broken link) plus the word "High", "Low", "In range", "Unverified", "Source deleted". Order top to bottom: header block (name, age, date of birth, "Visit summary"), Allergies, Medicines, Out of range (table: Test | Value | Unit | Date | Report range | Status), Key trends (table per test: Date | Value | Status), footer line with date made and disclaimer. Fixed section heights from config guarantee exactly one page; any overflow becomes "and N more in the app". Fonts: Noto Sans bundled (tokens 5.1). Passes the greyscale test (STORY-032 AC-4). Minimum printed size to be confirmed with the owner (Q14); this spec says 11 pt.
Keys `m.visit.title|who|allergies|medicines|outOfRange|keyTrends|footer|more|print`.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | A person with no data still gets one page with every section showing "None recorded" (STORY-031 edge); Print is still available |
| Loading | "Building the summary..." with static text, then the sections; Print is disabled with the reason "Getting ready" until done |
| Error | If a section's data cannot load, no summary is produced: "We could not build the summary. <Section name> did not load. Try again." (STORY-031 edge). No printer or print cancelled: nothing changes, the user stays on VS-1 |
| Offline | Works from the saved copy for own person ("Offline. Showing what is saved on this phone." banner); printing to PDF works offline; another person: "Available when online" and the Print button is disabled with that reason |
| Locked | Lock screen CM-6 first; the print preview content is not visible in the recents thumbnail |
| No permission | Every role may produce the summary for any person (read-only output): Owner, Caregiver, Member and Viewer all see the Print button |

## Calm Mode variant
Reached only from the "Print visit summary" link on Home (level 2). One large Print button; sections in `type.calm.*`; same data; no settings. Printing uses the same page.

## Accessibility
Sections are headings; tables on screen are real tables with header cells (TalkBack reads "Test, Value, Unit ..." once, then rows). The small line drawing has a text alternative equal to its table, so it carries no information alone. Status is icon + word everywhere. Print button label "Print visit summary". 200% font: sections stack, the button stays pinned; the print layout is independent of the system font scale (fixed A4 sizes). The printed file is a PDF with real text (not an image) so it can be read by assistive tools.

## Decisions
- OD-020 (decided 19 Dec 2026): record screens are secure (FLAG_SECURE), so the visit summary is the way to share; it is generated for printing or saving as PDF.
- Not owner decisions: key tests list, N values per trend, identifiers and allergy source (A-Q14, Q15, with the clinical-data-specialist); printed sizes ruled by design-manager (11 pt body and disclaimer, 9 pt date line only); Doctor Mode has no Print.
