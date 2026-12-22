# Web flow: Doctor Mode (hand the screen to the doctor)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/doctor-mode.md` (DM-1 to DM-3; copy and keys `m.doctor.*` unchanged). Names: `docs/design/NAVIGATION.md` section 6. Tokens: `docs/design/tokens.md` (`type.doctor.*` in px on web, section 8). Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.doctor.*`.
Stories: STORY-029 (AC-2 web: one click on "Show Doctor" opens it for that person; wording change pending), STORY-030 (AC-3 same as AC-2 on web; AC-8 axe clean), STORY-028, STORY-026, STORY-027, STORY-015, STORY-084, STORY-090, STORY-074.

Purpose and content are the same as mobile: one person, out-of-range values first, key values, a trend and the source page, no login for the doctor, nothing editable. On web the doctor is looking at a laptop or a desktop monitor that the family member has signed in on, usually in the doctor's room or at a clinic desk. Desktop adds room (a wider screen shows more cards at once); it adds no feature.

## Entry
Button "Show Doctor" (same label as Android, REQ-027; filled) on Home (Standard, inline; Calm, in the rail or pinned) and on the person page FS-5. One click, for the person currently shown; no choice, no confirmation (STORY-029 AC-2 says "Doctor Mode" for the web button; design-manager ruled "Show Doctor" on both platforms and asked the requirements-analyst to change the AC wording). Opens as a full-page route `/doctor/<person>` with no shell: no rail, no bottom bar, no person button, no account menu, no search, no settings link. The only chrome: "Back to my app" at the top left and the disclaimer footer. The tab title is "Doctor Mode - <name>".

## Screens and layout

| ID | Title | One main action |
|---|---|---|
| DM-1 | Doctor Mode: Latest results | open a value (cards are the actions); no filled button |
| DM-2 | Doctor Mode: trend (title = the test name) | Back |
| DM-3 | Doctor Mode: Report page | Back |

### DM-1 Latest results
Regions in the mobile order: "Back to my app" (icon `arrow_back` plus words, `type.doctor.label` 24 px, 56 px high); header (name `type.doctor.headline` 40 px, "Age 71", "Latest results" `type.doctor.title` 32 px); "Out of range" section of cards; "Other key results" cards; link row "Emergency card" (read-only, same Doctor style; pending D3 of mobile); disclaimer footer in `type.doctor.label`. Card: test name (28 px), value (`type.doctor.value` 56 px, tabular figures) and unit, status triple (icon 40 px, colour, word), "Report range 150 to 199 mg/dL" and the date, the change line ("Up 12 since 14 Jun 2026" with an arrow icon, never better or worse), chips "Unverified" and "Source deleted" ("No range on report" uses its own status icon, colour and word from the tokens, `status.noRange`, never the In range tick). The whole card is one link to DM-2. If none are out of range: "None out of range". No values: "No results recorded" (`type.doctor.headline`). Pending values are never shown.

| Width | Layout |
|---|---|
| 360 | One column; the first out-of-range card is visible without scrolling at 360 x 640 (STORY-030 AC-1); cards 96 px or more |
| 768 | Header across the top in one row (name and age left, "Latest results" under it); cards in a 2-column grid. Doctor sizes stay (28 px body): the larger screen is used for more cards at once, not for smaller text |
| 1280 | Page container 72rem. Left column 2/3: header, "Out of range" cards in a 2-column grid, then "Other key results". Right column 1/3 (sticky): the "Emergency card" link card and the disclaimer. DOM order: back button, header, out of range, other key results, emergency card, footer; the right column is the later part of the same order. No part of the page is hidden at any width: a doctor does not have to find a menu |

No text scale cap on web: mobile caps extra system scaling at 1.3 (tokens Q5) because a phone screen is small; on web the browser zoom is the doctor's or family member's own choice and the layout reflows (cards wrap). `type.doctor.*` sizes apply regardless of the base font setting, in rem (28 px = 1.75 rem), so browser text-size settings scale them.

### DM-2 Trend (one click from DM-1)
Header "Cholesterol 2014-2026" (test name plus first and last year, STORY-030 AC-7), "Back" as above. The chart as `trends.md` TR-2 at Doctor sizes: axis and labels at least 24 px, markers 20 px with the tokens 4.2 shapes, 3 px lines with patterns, direct labels, band with limit labels. Layout: 360 chart 320 px high scrolling at 56 px per year with "Earlier" and "Later" (56 px); 768 chart 420 px high, 12 years or fewer unscrolled; 1280 chart 520 px high; the Doctor type needs a larger year slot of 72 px, so 13 years need about 940 px of chart width, which fits at 1280 without scrolling (more than about 14 years scroll and show "Earlier" and "Later"). A click or Enter on a point opens a panel inside the screen (no new level): date, value, unit, status triple, range, chips, and "See on report" (opens DM-3). At 1280 the panel sits on the right of the chart; at 768 and 360 under it. Preset multi-test charts open here read-only: the legend is text, with no "Add a test" and no legend buttons that change the chart. "Show as list" (read-only table) is available. Hover tooltip and arrow-key model as in `trends.md`.

### DM-3 Report page (two clicks from DM-1)
Page image full width of its region with the source row framed (4 px `color.primary` plus label "Row for LDL cholesterol", icon plus words), "Bigger", "Smaller", "Previous page", "Next page" (`type.doctor.label`, 56 px), "Back" to the trend. 360: image full width; 768 and 1280: image up to 56rem in a scrollable labelled region. Failure: "We could not open this page. Needs a connection" with Back. Source deleted: no link exists.

## Leaving Doctor Mode on the web (OD-004, decided 19 Dec 2026)

The web has no app lock. "Back to my app" returns at once and the browser Back button does the same. After 10 minutes without a keypress, click or touch in Doctor Mode the session in this tab ends and the page shows SI-5 "Sign in again" (web copy). Reason: a browser left open on a clinic desk must not open the whole family's records; Google sign-in is the web's only lock. Considered and not chosen: no idle timeout, and re-sign-in with Google to leave.

### Browser Back and every other way out
There is no other path out of Doctor Mode than "Back to my app". Specifically: the browser Back button from `/doctor/<person>` behaves exactly as "Back to my app" (OD-004: it returns to the screen the person came from; the route replaces its history entry so Back cannot step through DM-2 and DM-3 into the family's screens by accident: from DM-3 Back goes to DM-2, from DM-2 to DM-1, from DM-1 it acts as "Back to my app"). Alt+Left, the mouse back button and swipe-back are the same browser Back. Typing another app address in the address bar or opening a new tab is outside the app's control: a new tab opens the signed-in app (the session is the only lock on web), which is why the 10 minute idle end of session matters. No link, menu, logo, keyboard shortcut or Escape inside Doctor Mode leaves it (Escape only closes the point panel). Internal links never leave the doctor routes. The idle rule applies to the tab as a whole.

Opening Doctor Mode for a person is one "view" entry in Activity (ADR-003). A "Leave" confirmation is not used (undo rule); no dialog.

## Keyboard flow and focus order
- On arrival focus is on the h1 (the person's name; W-2), so a screen reader reads whose record it is first. The first Tab stop is "Back to my app". Then: cards in DOM order (each card one link, accessible name "<test> <value> <unit>, <status word>, report range <low> to <high>, <date>, unverified", STORY-074 AC-3), "Emergency card" link, footer (not focusable).
- DM-2: "Back to my app" is replaced by "Back" (to DM-1); then "Show as list", "Earlier" and "Later" (when present), the chart (one stop, arrow keys as in `trends.md`), the point panel, footer. DM-3: "Back", zoom and page buttons, the page region (focusable so it scrolls by keyboard).
- Escape in DM-2 and DM-3 closes an open point panel first, then does nothing more (it does not leave Doctor Mode: leaving needs the button, so a stray key press cannot hand the screen back).
- Focus ring: 3 px `color.primary` (tokens 6), ring thicker at Doctor size is not needed (3 px against 56 px targets is clear); targets 56 px.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | DM-1: name and age, then the empty text of `slice5-6-addendum.md` S6-B1 (never "No results recorded" while reports exist); the Emergency card row stays; disclaimer footer. DM-2 not reachable |
| Loading | Header at once; "Loading results..." in large type (static) |
| Error | "We could not load this person's results." in large type and one big "Try again"; "Back to my app" stays |
| Offline | Banner in large type `w.common.offlineBanner` ("Offline. This page needs a connection."). A page already shown stays; opening a trend or page not yet loaded shows "Needs a connection". Starting Doctor Mode offline is not possible (the first click shows "Needs a connection" and stays on the page). Differs from Android, where the own person opens offline |
| Locked | No lock on web (W-5). Doctor Mode is reachable only from a signed-in session; the 10 minute idle rule (OD-004) applies |
| No permission | Every role (Viewer too) may open Doctor Mode for any person; nothing is editable for anyone, the Owner included, so nothing is hidden or greyed |

## Calm Mode on web
Doctor Mode is the same whether Calm is on or off (STORY-030 edge). Calm users reach it from the filled 72 px "Show Doctor" button, visible on all three tabs.

## Zoom, motion, print
- 200% zoom: the 360 layout; cards stack, text never clipped; the footer is at the end of the page. Browser zoom of Doctor sizes (56 px values) up to 200% means a value of about 112 px on a 640 px viewport: each card is one value per row; allowed to wrap onto the next line without clipping.
- Reduced motion: no transition between screens (page cut, 0 ms).
- No print control in Doctor Mode (print is a share-like action; mobile D3 recommends no). The browser's own print still works and prints the page with the same black-on-white print rules as other screens; the app does not hide that.
- Axe: zero violations is a test (STORY-030 AC-8).

## Open points
- D4: leaving Doctor Mode and the idle rule on web (above). Needs the owner.
- Doctor sizes (tokens Q4) tested at arm's length with a doctor, on a laptop as well as a phone.
