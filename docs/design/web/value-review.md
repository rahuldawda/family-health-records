# Web flow: values to check (value review)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/value-review.md` (VR-1 to VR-4; copy and keys `m.review.*` unchanged; the user never sees a score or a percentage). Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md` sections 3 and 6. Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.review.*`.
Stories: STORY-014 (AC-3 web reject), STORY-013, STORY-015 (AC-3 web: "See on report" opens the page with the row highlighted), STORY-019 (AI suggestions are Android only; web shows parser output only, STORY-019 AC-5, so the "Suggested by on-device AI" chip appears on web only for values that an Android phone produced), STORY-012, STORY-074, STORY-083, STORY-084, STORY-090.
Cross-device: pending values are stored in Supabase so review works on the web (OD-005, decided 19 Dec 2026).

Desktop adds room: the whole report page beside the extracted values. It adds no function.

## Screens

VR-1 Values to check (list), VR-2 Check this value (one value per screen), VR-3 Change this value (dialog on web), VR-4 Unreadable row. Same one-value-at-a-time rule as mobile at every width.

### VR-1 Values to check
Summary line "7 values to check in 3 reports"; list grouped by report ("Lab report, 14 Jun 2026, Asha", "<n> to check"); main "Start checking"; "2 rows could not be read" row opens VR-4. Done state "Nothing to check" with check_circle and "All done" (icon plus words).

| Width | Layout |
|---|---|
| 360 | List rows 72 px with a chevron; "Start checking" full width at the top |
| 768 | Table (Report, Person, To check) with the report cell as the link; "Start checking" in the heading row |
| 1280 | Same table, 56rem wide; summary line left, "Start checking" right |

### VR-2 Check this value
Regions in the mobile order: progress ("Value 2 of 7") and report line; picture of the source row; "Read as" block (test name, value in `type.value` 36 px, unit, "Report range 150 to 199 mg/dL", status triple, chip "Unverified" with help icon); AI chip (above the block) when `src = nano`; question "Does this match the paper?"; buttons "Yes, it matches" (main), "No, change it", "More" (menu: "Not a test result", "Skip for now"); disclaimer footer.

| Width | Layout |
|---|---|
| 360 | As mobile: crop at least 140 px high, full width, buttons "Bigger" and "Smaller" under it (mouse wheel zoom is not required; buttons are the way), "Open full page" text button; then the block, question and buttons. Buttons follow the content (not pinned; web documents scroll, W-3 reasoning in `upload-and-share.md`). The three buttons stack: "Yes, it matches", "No, change it", "More" |
| 768 | Two columns (tokens 6.0b): the source-row strip left, at least 220 px high, with the row centred and a 48 px margin of the page around it; the "Read as" card, question and buttons right. right column at least 22rem, the picture takes the rest. At normal text size "Yes, it matches" (filled) and "No, change it" are always in one row, equal halves (words may wrap inside a button), "More" under them; at larger text sizes they may stack. One column in Calm and when the window is narrower than 768 px (200% zoom included) |
| 1280 | Side by side, in DOM order picture first, then the values. Left pane (about 58%): the whole saved page image, scrollable inside its own region (a labelled `region` "Page 2 of 3 of the report", focusable with `tabindex="0"` so it can be scrolled by keyboard), with the source row scrolled into view and framed by a 4 px `color.primary` frame plus a label chip above the frame "Row for LDL cholesterol" (icon plus words, never colour alone; icon name to be chosen by react-developer, NAVIGATION lists none for this). Page buttons under it: "Bigger", "Smaller", "Previous page", "Next page". Right pane (about 42%, sticky): progress, report line, "Read as" block, question, buttons, footer. The crop view of mobile is not shown separately on 1280 (the page already shows the row); "Open full page" is not needed and is not rendered |

The frame is a 4 px solid outline in `color.primary` (at least 3:1 in all four sets, tokens appendix A) with a 2 px `color.surface` gap, so it is visible on any paper colour; in black and white print-outs and forced-colors mode the label chip and the frame shape still carry it. The picture is a document image: it has the alt text "Row from the paper: <raw text>" at 360 and 768, and at 1280 the page image alt is "Page 2 of 3 of a lab report from 14 Jun 2026; the highlighted row is LDL cholesterol".

After "Yes, it matches": the value becomes confirmed, snackbar "Marked as matching. Undo" (W-4: 15 s, pauses on hover and focus), the next value loads in place, focus moves to the new value's progress line ("Value 3 of 7"), announced by the live region. "Not a test result": "Removed from your values. Undo". No "are you sure?".
Picture fails to load: the picture area says "We could not show the picture" and "Open full page" (360 and 768) or "Try again" (1280); "Yes, it matches" still works; text "Check against your paper".

Why the labels changed (design-manager blocking 1; team-lead position 5): "Correct" can be read as "fix this"; the answers now match the question "Does this match the paper?". Keys `m.review.check.correct` and `.change` keep their names; only the English text changes.

Status on this screen uses the tokens' full set, including `status.noRange` ("No range on report") with its own icon and colour, never the In range tick.


### VR-3 Change this value (dialog)
Fields: "Value" (`inputmode="decimal"`, decimal point `.`), "Unit" (a `select` limited to units valid for the test; typing an unknown unit is not possible, so "This unit does not fit <test>" appears only when a value arrives from outside the list), "Report range low" and "high" (optional, as printed). Hint "Type what is printed on your paper." Main "Save". Dialog per W-3: first focus is "Value"; Escape or "Cancel" changes nothing; focus returns to "Change". At 1280 the dialog opens over the right pane only (a 28rem sheet anchored right, still a modal dialog) so the page image stays visible while typing.

### VR-4 Unreadable row
Picture of the row (at 1280 the full page with the row framed), the line "We could not read this row. You can type it in.", fields test name (a combobox with search over the dictionary; ARIA combobox pattern with a listbox, arrow keys, Escape closes), value, unit, range as printed; main "Save value", text "Skip". Handwritten pages never show here.

### Values on a report (read-only list in DF-3)
Defined in `documents-filters-search.md`; rows have "To check" chip, "Unverified" chip, "Source deleted" chip, "See on report", "Matches the paper" (people who may confirm; replaces "Mark as correct").

## Keyboard flow and focus order
- VR-2 at 360 and 768: h1 "Check this value", progress, "Open full page" or zoom buttons, "Read as" block (not focusable, read as text), "Yes, it matches", "No, change it", "More", footer. "More" is a menu button (`aria-haspopup="menu"`): Enter or Down opens, arrows move, Escape closes and returns focus.
- VR-2 at 1280: skip link, Back, h1 (focus lands here on arrival; it is not a Tab stop), page region (one Tab stop for the scrollable page; then "Bigger", "Smaller", "Previous page", "Next page"), then the right pane: progress, block, "Yes, it matches", "No, change it", "More". From the arrival focus on the h1, "Yes, it matches" is at most 7 Tab presses away (6 with these controls); the count does not start at the top of the document, from where the skip link reaches it in 2 presses (design-manager ruling, 23 Dec 2026, `docs/design/reviews/s5-a11-tab-order.md`); the page region is first because it is first in the reading order and screen-reader users read the row text before answering "Does this match the paper?". The skip link "Skip to the buttons" (`w.review.skipToButtons`) is visible on focus and is the first stop inside main. No single-key shortcuts (WCAG 2.1.4).
- Dialog and combobox patterns: W-3.
- Focus ring and sizes: tokens section 6.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | "Nothing to check" with check_circle and "All done" |
| Loading | Block placeholders and "Loading the picture..." (static under reduced motion); buttons present, `aria-disabled` with the reason "Loading" for under 1 s; never a blank screen |
| Error | Save fails: "We could not save. Your answer is kept. Try again." (the value stays on screen). Picture fails: above. List fails: `common.loadFailed` with "Try again" |
| Offline | Banner `w.common.offlineBanner`. Values already on screen stay readable; "Yes, it matches", "No, change it", "Save value" show "Needs a connection" and are disabled (saves made offline are not supported, ADR-006 item 5; the web stores nothing). The picture is not fetched offline: "Needs a connection" in its place |
| Locked | Not applicable (no web app lock; calm-mode.md W-5) |
| No permission | Owner and Caregiver: any person. Member: own person only. Viewer, and Member on another person: values and picture visible, no "Yes, it matches", "No, change it", More, "Matches the paper" controls (not rendered); the line "Only the owner, a caregiver or <name> can check these" |

## Calm Mode on web
One value per page at every width; the layout is the 360 one even at 1280 (single column, centred 44rem), because side-by-side is more to take in for the first-time 70-year-old. Picture at least 12rem high; `type.calm.value` 44 px; buttons "Yes, it matches" and "No, change it" 64 px; "Not a test result" and "Skip for now" under "More". The words "Unverified" and "Suggested by on-device AI - please check" stay.

## Zoom, motion
200% zoom: the 1280 layout becomes the 768 or 360 layout; no horizontal scroll; the page image scales to the container width (zoom inside the picture uses the "Bigger" button, which enlarges inside its own scrollable region, the one allowed two-dimension scroll, WCAG 1.4.10 exception for images of documents). Reduced motion: scroll-to-row is an instant jump (`scroll-behavior: auto`); no highlight animation.

## Open points
- OD-005 and OD-006 decided: pending values are on the server; confirmed values solid, auto-read hollow.
- Skip link "Skip to the buttons" is my addition for the 1280 layout.
