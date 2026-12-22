# Web flow: visit summary (one A4 page, print CSS)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/visit-summary.md` (VS-1; copy and keys `m.visit.*` unchanged; "the web print stylesheet is the same"). Tokens: `docs/design/tokens.md` section 8 (Print: A4, black on white regardless of theme, body at least 11 pt, status by icon and word not colour, tested in greyscale), sections 3 and 5.1. Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.visit.*`.
Stories: STORY-031 (content; AC-7 trimming; the preview equals the print), STORY-032 (AC-1 print to PDF is exactly 1 page A4 by Playwright `page.pdf`; AC-2 text present and smallest font at least the print minimum; AC-4 navigation, buttons and colour that carries meaning replaced by words, legible in black and white), STORY-028, STORY-084, STORY-052, STORY-053, STORY-090.

## Entry
Home (Standard: row "Visit summary"; Calm: text link "Print visit summary" at the end of Home) and the person page FS-5. Not inside Doctor Mode (D3: no print control there). Opens for the person currently shown. Every role may produce it (read-only output).

## Screen VS-1 Visit summary: on screen

The screen shows the sections that will print, in the printed order (STORY-031 AC-1), from the same model and the same trimming rule, so the content of the preview equals the content of the print. Only layout differs below 1280.

| Width | Layout |
|---|---|
| 360 | One column of sections in the app's type (18 px body), not a shrunken page picture. Main "Print" (filled, 56 px, full width) at the top under the h1 and again at the end (two buttons with the same label and accessible name "Print visit summary"; both call the same action). On web the button is not pinned |
| 768 | One 44rem column of sections; tables become real tables with scroll inside a labelled region if narrower than the table. "Print" right of the h1 |
| 1280 | A sheet preview: a white A4-proportioned sheet (210 mm by 297 mm in CSS `mm`, about 794 by 1123 px) with a 1 px `color.outline` border and no shadow beyond `elevation.dialog` tone, in the middle column; the sheet shows exactly the print layout (the same print stylesheet is applied to it, scaled only by the browser zoom). To the left of the sheet (14rem) the h1 "Visit summary", "Print", and the tip below. Reading order: h1, "Print", tip, the sheet |

Because the on-screen sections at 360 and 768 are laid out in app type while the print is laid out on A4, the guarantee is: same data, same order, same trimming, same words (and the 1280 sheet is the print layout itself). The visual preview of the A4 layout exists only at 1280; at smaller widths the person can still choose "Print" and use the browser's own preview.

Tip text beside "Print" (`w.visit.printTip`): "In the print window, choose A4 and turn off 'Headers and footers' so the web address is not printed. To save a PDF, choose 'Save as PDF' as the printer." Reason for the first part: the browser can add the page address and date in the margins and the address may contain identifiers; CSS cannot remove the browser's header and footer reliably (I did not verify this against the CSS Paged Media status in browsers today; react-developer to test in Chrome, Edge and Firefox, and the print check in STORY-032 AC-1 uses Playwright's `page.pdf`, which has its own header switch).

"Print" calls `window.print()`; cancelling the dialog changes nothing; no temporary file is created by the app. The page carries no QR code and no link (STORY-032 edge). Sending the PDF by message is not offered.

## Print stylesheet (the deliverable for STORY-032)

Applied with `@media print` and also to the 1280 sheet. All values below are decisions of this spec except where a source is named.

### Page box
- `@page { size: A4 portrait; margin: 15mm; }` (margin as the mobile spec; A4 = 210 x 297 mm). The usable area is 180 x 267 mm.
- `html { color-scheme: light; }`, `body { background: #fff; color: #000; }` regardless of the on-screen theme (tokens section 8: black on white regardless of theme; dark theme and forced-colors never reach the print). `-webkit-print-color-adjust` / `print-color-adjust: exact` is NOT relied on: nothing that carries meaning is a background.
- Hidden in print (`display: none`): skip link, header, rail, bottom bar, account menu, person button, banners (offline, update, errors), "Print" buttons, the tip, snackbars, the focus ring, hover tooltips, the sheet border and shadow. Nothing of the app shell appears.

### Type
| Element | Size | Weight |
|---|---|---|
| Person name | 18 pt | 700 |
| Section headings | 14 pt | 700 |
| Body, table text, values | 11 pt (at least; mobile spec and tokens 8) | 400 |
| Disclaimer the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`) | 11 pt (`print.type.body`; a required safety statement is not the smallest text on the sheet; design-manager) | 400 |
| "Made on <date>" line only | 9 pt (`print.type.footer`) | 400 |
- System font (tokens 5.1), Western digits, tabular figures for values (tokens 5.1). Line height 1.35 in print. No italics for values, no all-caps. The mobile minimum (11 pt) is a design proposal pending owner (Q14), not a cited standard.
- Pt units are used in print only (the one place tokens use fixed sizes); the screen uses rem.

### Content order (STORY-031 AC-1)
Header block (name 18 pt, age, date of birth, "Visit summary"; sex only if stored), Allergies, Medicines, Out of range (table: Test | Value | Unit | Date | Report range | Status), Key trends (one small table per test: Date | Value | Status, plus a small line drawing), footer line "Made on 19 Dec 2026" and the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`)
Empty sections print "None recorded" (never "No allergies"). A person with no data still gets one page with every section.

### Status without colour (STORY-032 AC-4)
Each status prints as an inline SVG icon of a different shape plus the word, 12 pt, both in black: High = arrow up, Low = arrow down, In range = tick in a circle, Unverified = question mark, Source deleted = broken link (the tokens section 3 icons `arrow_upward`, `arrow_downward`, `check_circle`, `help`, `link_off` drawn as black outlines). The icon is `aria-hidden`, the word is text. Inline SVG, not CSS backgrounds or icon fonts, because browsers do not print backgrounds by default. Greyscale test: print to PDF, convert to greyscale, every status is still distinguishable by shape and word (STORY-032 AC-4 test). A High value is not drawn bold or coloured: the word carries it.

### Page-break rules
- The summary is exactly one page: no `page-break-before/after` is used; there is no deliberate break.
- Fixed section limits from config guarantee the fit (STORY-031 AC-7): when there is more than fits, the most recent items are kept and the line "and 4 more in the app" is added; the screen model does the trimming, not CSS clipping. `overflow: visible` everywhere (no `overflow: hidden` that could cut text).
- Defensive rules in case a browser lays out slightly longer: `h2 { break-after: avoid; }`, `tr, section { break-inside: avoid; }`, `thead { display: table-header-group; }`, `orphans: 3; widows: 3`. If a second page still occurs, the e2e check in STORY-032 AC-1 (PDF has exactly 1 page) fails the build; the fix is to lower the configured maximums, never to shrink type below 11 pt.
- Table cells do not wrap numbers: `white-space: nowrap` on Value, Unit, Date columns; Test and Report range may wrap.

### Links, images, charts
- No link underline or URL expansion (`a[href]::after` is not used); there are no links in the printed sheet.
- Small line drawing for Key trends: inline SVG, black strokes only, each test uses one line style, points use the tokens 4.2 shapes (circle, triangle up, triangle down, hollow for Unverified); the table beside it holds the same values as text, so the drawing carries no information alone (mobile spec).
- No logo image, no text in images.

### Accessibility of the printed PDF
Printing to PDF from the browser yields a PDF with real text. A tagged PDF (reading structure) is not guaranteed by the browser's print-to-PDF and is not claimed; the on-screen page is the accessible version (real headings and tables).

## Keyboard flow and focus order
- Skip link, header and nav (W-2), then h1 "Visit summary", "Print" (first control), then the sections' content (tables are not focusable; a table scrolled inside a region at 768 gets `tabindex="0"` so it can be scrolled), then the second "Print" button at 360 and 768.
- "Print" opens the browser dialog; when it closes, focus is back on "Print".
- `Ctrl+P` also works because it is the browser's; the print stylesheet applies to it as well. No other shortcut is added.
- Focus ring: tokens section 6 (screen only).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | A person with no data gets one page with every section "None recorded"; "Print" is available |
| Loading | "Building the summary..." (static text); "Print" is `aria-disabled` with the reason "Getting ready" until done. Printing before the model is ready is not possible (the print stylesheet hides the incomplete page and the button is disabled; `Ctrl+P` during loading would print "Building the summary..." only: the sheet is `aria-busy` and the print rule hides `[aria-busy=true]` content, replaced by the words "The summary was not ready. Try again." in print) |
| Error | If a section's data cannot load, no summary is produced: "We could not build the summary. <Section name> did not load. Try again." (STORY-031 edge); "Print" disabled. No printer or print cancelled: nothing changes |
| Offline | Banner `w.common.offlineBanner`. A summary already built stays on screen and can be printed (printing needs no server) as long as the tab is open; a new visit or reload needs a connection: "Needs a connection". Differs from Android, which builds it from the saved copy. Print to PDF works offline for the page already built |
| Locked | Not applicable (no web app lock; calm-mode.md W-5) |
| No permission | Every role (Owner, Caregiver, Member, Viewer) sees "Print" for any person (read-only output) |

## Calm Mode on web
Reached only from the "Print visit summary" link at the end of Home (level 2). One large "Print" button (64 px), sections at `type.calm.*`, one column at every width, no sheet preview at 1280. The print result is the same A4 page.

## Zoom, motion
- 200% zoom: single column, "Print" repeated at the end; the print layout is independent of browser zoom and of the base font size (fixed pt and mm), so a zoomed browser still prints one A4 page. At 1280 the sheet preview scales with zoom and scrolls inside the page; below 1280 it is not shown.
- Reduced motion: no animation exists on this screen.

## Token change proposals from this file
- T-3: add print tokens: `print.page` A4 portrait, `print.margin` 15 mm, `print.type.name` 18 pt, `print.type.heading` 14 pt, `print.type.body` 11 pt, `print.type.footer` 9 pt (date line only), `print.lineHeight` 1.35. Reason: both apps use the numbers and tokens section 8 only gives the minimum.

## Open points
- Q14 (key tests, N values per trend, print minimum): team-lead item, settled with clinical-data-specialist in slice 7; design uses 11 pt body and disclaimer, 9 pt for the date line only.
- The browser's header and footer cannot be controlled by us; tip text above (to be tested in three browsers).
