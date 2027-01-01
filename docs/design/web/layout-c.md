# Web: layout C on every screen

Owner: web-designer. Status: DRAFT for design-manager review. Date: 22 Dec 2026. Owner decision: OD-034.
Values: `docs/design/tokens.md`. Component list: `docs/design/c-layout-components.md`. Colours and light or dark:
`docs/design/web/appearance.md`. The other files in this folder keep their behaviour, copy, states, roles and focus order;
**where one of them describes a look that differs from this file (cards, borders, fonts, chips, rows), this file wins.**
No token is forked; proposals are in section 9. Stories: STORY-103 to STORY-107.

## 1. Page frame

| | 360 (360 to 767) | 768 (768 to 1279) | 1280 and up |
|---|---|---|---|
| Side padding | `space.4` | `space.4` | `space.4` |
| Content | one column | one column up to 48rem (forms and lists 38rem) | container 80rem; two columns only where section 5 says; text at most 38rem |
| Sizes | tokens 5.2 | Standard: tokens 5.3 (STORY-128); Calm: as before | Standard: tokens 5.3, full width up to 90rem; Calm: as before |
| Navigation | bottom bar | left sidebar, words or icons (STORY-121) | left sidebar, words or icons (STORY-121) |

Page `color.surface`; content sits on it in groups. Font: `system-ui, -apple-system, "Segoe UI", Roboto,
"Helvetica Neue", Arial, sans-serif`; no font file. Root size is never set in px. Smallest text `type.caption`, body `type.body` (Calm and
Doctor scales as tokens 5.2). Lab values use `tabular-nums`. No shadow on content; `elevation.dialog` on modals only.

**Large title**: every screen's h1, `type.headline` (Calm `type.calm.headline`), left aligned, first in the content under
"Back" or the person button. It wraps, never truncates, scrolls with the page (no collapsing or sticky bar), takes focus on
arrival (`tabindex="-1"`).

## 2. Shared components

**Grouped list.** A `ul` on `surfaceContainer`, `radius.md`, no border or shadow. Each row has padding `space.3` x
`space.4`, height at least 56 px (Calm 72), words in `onSurface`, **not underlined**. 1 px `outlineVariant` separator
between rows, inset `space.4`. Optional heading above (`h2`, `type.bodySmall`, `onSurfaceVariant`, sentence case),
`space.5` between groups. A row that opens something is one link or button with the icon, the words, any second line and
a chevron (`onSurfaceVariant`, `aria-hidden`). A row that only shows information has no chevron, hover or focus. Hover
(8%) and press (12%) are `onSurface` state layers. No `overflow: hidden` on the group.
Focus ring in a group: **inset**, 3 px `primary` with a 1 px `surface` inner gap, following the group's radius on the first
and last rows, so a neighbour or corner never cuts it. Everywhere else the ring is as tokens 6.

**Card** = a group with one row or block. A card that is one link has one Tab stop; a card with a second action (Home
value row, "See on report") keeps two, as before.

**Status pill** (`.range-status`, `.range-chip`): `radius.full`, container fill, icon 18 px in the status colour, word in
the `onContainer` colour, `type.bodySmall` weight 700, padding 4 x 12. Calm: icon 24, word `type.calm.bodySmall` 700,
padding 6 x 14. Doctor: icon 40, word `type.doctor.label` 700, padding 8 x 16. Icon, colour and word always together;
wraps, never truncates; goes to its own line when it does not fit. Source deleted and "Can't tell if High or Low" as
tokens 3 (one pill with both words; noRange colours). Forced colours: transparent fill, 1 px `CanvasText`
border. A system `error` style is never used inside a value row or pill.

**Range bar** (`RangeLine.tsx`, tokens 4.3, drawn from `rangeLineLayout` in `packages/core`): inline SVG, full row width,
24 px high on cards (Calm 28, table rows 18 with `look="table"`), unverified hollow, the limits under the band on cards and
in Calm. Positions are SVG attributes, never a `style` attribute (CSP). `aria-hidden`, not focusable, fixed height under
text zoom. Forced colours: `CanvasText` strokes. Used on Home value rows and DF-3 value rows only; absent when tokens 4.3
says so. `RangeLineNote.tsx` explains it once per page. The words "Report range ..." or "No range on report" are always there as text.

**Value row**, DOM order: test name (`type.title`), value and unit (`type.value`), pill, range line, range text, date and
change line on Home. TR-1, VR-2 "Read as" and DF-3 rows have no change line; TR-1 and VR-2 have the range text and no bar (tokens 4.3).

**Buttons** `radius.lg`, no shadow. Filled `primary`, one per screen. Outlined: 1.5 px `outline`, `primary` words. Text:
`primary`, underlined. Destructive: `error` words and border, or `error` fill in the final dialog. Sizes unchanged (56,
Calm 64, Show Doctor 72). Width: full at 360; 24rem at most from 768.

**Fields** 56 px, `surfaceContainer`, 1 px `outline` (2 px `primary` on focus), `radius.lg`, label above. **Radios and
checkboxes** in a group: 24 px mark, unchecked 2 px `outline`, checked `primary`; the whole row is the target.

**Banners** `radius.md`: information `primaryContainer`; error `errorContainer` with `error` icon and words; neutral notice
(duplicate, waiting) `surfaceContainerHigh`, 1 px `outline`, `info` icon.

**Dialogs, sheets, popovers, snackbar** (`ModalDialog.tsx`, `Snackbar.tsx`, `PersonSheet.tsx`): `surfaceContainerHigh`,
`radius.md` for dialogs, popovers and snackbar; a full-width sheet at 360 has `radius.xl` top corners; scrim
`color.scrim`; groups inside use `surfaceContainer`. Behaviour as calm-mode.md W-3 and W-4.

**Tabs** (bottom bar and sidebar): icon plus word; in the sidebar the person can hide the words (STORY-121). Selected: `primaryContainer` pill (`radius.full`) behind the icon
(64 x 32; Calm 72 x 40), `onPrimaryContainer` icon, word weight 700 in `primary`, `aria-current="page"`. Unselected:
`onSurfaceVariant`, weight 400. In the Calm rail and large-text rows the pill is the whole item, word and icon in
`onPrimaryContainer`, with the tick kept. Forced colours: 2 px `Highlight` border on the selected item. Standard shows the
destinations built so far (today Home and More), same names, order and icons as Android.

**Add a report (FAB)** (`AddReportFab.tsx`): icon `add` plus `upload.open` "Add a report", `primary` / `onPrimary`,
`radius.lg`, 56 px high, never icon only. Not rendered for people who may not add.

| | Standard | Calm |
|---|---|---|
| 360 | Floats bottom end, `space.4` in, above the tab bar, with a 2 px `surface` edge. Home and Reports only. The page has bottom padding and `scroll-padding-bottom` of bar + button + `space.4`, so no focused item or last line is hidden | Not floating: full-width outlined 64 px button in the content ("Show Doctor" is the filled one) |
| 768, 1280 | Not floating: filled button at the end of the large-title row | Outlined, in the content |
| Window shorter than 30em (200% zoom) | Not floating: full-width button after the content, before the footer | unchanged |

One button in the DOM, after the value content and before the footer (from 768, after the h1); only CSS moves it at 360.

## 3. States (the same on every screen)

| State | Look in layout C |
|---|---|
| Empty | Large title, then one group holding the flow's empty words and its one action |
| Loading | Title at once; static words in the group's place. No shimmer, no spinner alone |
| Error | `errorContainer` banner in the failed region only, with "Try again" |
| Offline | Banner under the top bar; controls that need the server `aria-disabled`, disabled colours at opacity 1 (tokens 2.2), reason line beneath |
| Locked | No web app lock (section 5.2) |
| No permission | Row or button not rendered; a group with no rows is not rendered; the flow's words for a stale address |

## 4. Keyboard, zoom, motion

Skip link, top bar, navigation, main; DOM order equals reading order; layout C changes no Tab order in any flow. Every
function works by keyboard; focus visible (section 2). Targets at least 48 px. 200% zoom of 1280 gives the 360 layout: no
horizontal scroll (charts and labelled regions excepted), nothing clipped; value, pill and row ends wrap under the name.
`prefers-reduced-motion`: every duration 0 ms; layout C adds no motion.

## 5. Screen by screen

"Column" means one 38rem column. Copy and keys are those of the flow file named; layout C adds no new English except where
`appearance.md` says.

### 5.1 Before a look is chosen (Standard scale, saved colours, no rail or tabs)

These follow the saved appearance; with nothing saved, Cool and the device's mode.

| Screen (flow file) | 360 | 768 | 1280 |
|---|---|---|---|
| SI-1 Sign-in (sign-in-and-invites) | Large title (app name), body, filled "Continue with Google", "Have an invite?" group (field, outlined "Use this link"), privacy link, public footer | Centred column, button 24rem | Two columns in 72rem: title and body; a group with the button, invite field and links |
| SI-2 invited; SI-3 to SI-6 | Title, body, role line in a group, main button; SI-3 and SI-4 show the error icon with words | Column | SI-2: action group on the right; others column |
| CN-1 to CN-4 consent; CN-3's four blocks (consent) | "Step n of 4", title, each block a group with heading, icon and word; checkbox as a group row | Column | As consent.md: step list left, in plain text |
| About you (FS-1), ChildConsent (FS-4), RecordAgreement (FS-6) (family-setup) | Fields in one group; ticks and method radios as group rows | Column | FS-1 "Why we ask" group on the right; others column |
| CM-1 How the app looks (calm-mode) | Two choice groups stacked; selected = `primaryContainer`, 2 px `primary`, the word "Selected" and a tick | Side by side | Side by side |
| Disclaimer step (S5-B5, addendum) | Title "Please read", text on the page, filled "I understand", text "Sign out"; uses the chosen look | Column | Column |
| Crash screen (`ErrorBoundary`) | Title, words, one button; colours come from the static CSS, so it draws even if the app failed | Column | Column |
| Public pages (public-pages) | Sections on `surface`; contents and "In short" as groups | as that file | as that file |

### 5.2 Lock

The web has **no app lock** (OD-004): no CM-2, no CM-6, no "Lock the app" row and no lock settings. What protects a web
session is Google sign-in: SI-5 "Sign in again" (also the Doctor Mode idle close, `w.doctor.idleClosed`), drawn as SI-5 above.

### 5.3 Home, shell and people

| Screen | 360 | 768 | 1280 |
|---|---|---|---|
| Home (calm-mode CM-3) | Person button, large title, "Show Doctor" (filled, 56; Calm 72), "Emergency card" outlined button, "Values to check" card while a value waits (above the results, OD-046), value rows in one group per section ("Out of range", "Latest results") with `h2` headings, "Add a report", disclaimer | Value groups in two columns, DOM order | Standard: left two thirds title, Show Doctor, Emergency card, value groups; right third "Values to check", level with the summary, and later rows. DOM order unchanged. Calm: one column |
| Home slots not yet built | `ShowDoctorSlot` (v1.1, OD-026), summary and values-to-check draw nothing: no empty group or heading | same | same |
| Person button and "Whose reports?" | Text button with initials and name; sheet of group rows, selected row "Selected" plus tick | Popover 22rem | Popover 22rem |
| More | Large title, one group: Family, Activity, Trash (when built), Settings, each icon, word, chevron | Column | Column |

### 5.4 Settings and its sub-screens

Settings is one group (CM-5 order): How the app looks (look, then colours and mode, on two lines), Your privacy, Download
my data, Leave the family, Delete my account, About and disclaimer, Trash. Rows not built or not allowed are absent. "Sign
out" is a text button under the group, not a row. Same in Calm with 72 px rows.

| Screen | 360 | 768 | 1280 |
|---|---|---|---|
| Settings | As above | Column | Column, nothing on the right |
| How the app looks (Calm or Standard, then colours and mode) | `appearance.md` | | |
| Your privacy (CN-5); consent settings | Agreed line, group of rows, "How to complain" card | Column | Complaint card on the right |
| Download my data, family export (`ExportScreen`, `ExportPage`) | Words in a card, filled "Download", progress words and bar in a card; partial failures as group rows | Column | "What is in the file" card on the right |
| Delete my account, deletion pending | Bullets in a card; "Download my data first" outlined, "Keep my account" filled, then 32 px and outlined `error` "Delete"; pending screen: one card with the date | Column | Bullets card on the right; DOM order unchanged |
| Withdraw consent (own, and FS-11 dialog) | Words in one block; destructive button last | Dialog 38rem | Dialog 38rem |
| Leave the family (FS-9), leave requests (FS-8) | "What goes with you" and "What stays" as two cards, stacked | Side by side | Side by side |
| Transfer ownership | People as radio rows in a group, consequence text, main button | Column | Column |
| About and disclaimer, licences | Text on the page; licences as group rows | Column | Column |

### 5.5 Family, invites, activity, trash

| Screen | 360 | 768 | 1280 |
|---|---|---|---|
| Family list, People and roles, Open invites, Activity, Trash | Grouped list; chips and second lines inside the row | The tables of family-setup, sign-in-and-invites and the addendum, drawn as one `surfaceContainer` block: `radius.md`, `outlineVariant` row separators, no vertical lines, `th` in `type.bodySmall` | Same table, wider |
| Person page (FS-5) | Title, header lines, "Show Doctor", rows in one group; "Withdraw consent" last, `error` words with icon | Two groups side by side | as 768 |
| Add a person, Edit details, Invite someone (SI-7) | Fields and radio rows in groups; reason line above the main button | Column | Form left, help card right |
| Invite ready (SI-8, `InviteLinkField`) | QR on a white square in every set, link in a card, filled "Copy link" | QR left, link right | same |
| Role, remove, approve dialogs | Dialog rules in section 2; roles as radio rows | | |

### 5.6 Reports, upload, values, trends

| Screen | 360 | 768 | 1280 |
|---|---|---|---|
| Reports (DF-1), filters, search | Search field, "Filter"; one group per year with `h2` year heading; "Add a report" floats | Table as 5.5 | Filter panel as a card on the left, table right |
| Report (DF-3), page (DF-4) | Header card; page thumbnails; value rows with pill and range line | Two columns as documents-filters-search | same; page image gets no colour filter |
| UP-1 Add a report | Full-width sheet; choices as 72 px group rows; "Choose a file" first, marked by a filled icon circle and weight 700 | Popover or dialog 32rem | Drop zone on Reports and Home: `surfaceContainer`, `radius.md`, 2 px dashed `outline`; dragging over: `primary` border and "Drop to add" |
| UP-2 Who is this for? | Radio rows in a group; disabled rows show the reason | Column | Column |
| UP-6 Getting ready, UP-8 Import many | Card with words, count and bar (`primary` on `outlineVariant`; the words carry it) | Column | UP-8 failed list in a right card |
| UP-7 Check before saving (`UploadReview`) | Each region a group; result card; neutral notices; filled "Save report" last. Page thumbnails have `radius.sm`. A value that shows a status uses the pill; **no range line** | Column | Two columns as upload-and-share, right one sticky |
| UP-9 Saved, refused, not allowed | Title with icon and words, one card, one main button | Column | Column |
| Values to check (VR-1 to VR-4) | List groups by report; VR-2 picture, "Read as" card with pill and range text, no range bar (STORY-130) (`type.value`), buttons | One column, row strip full width; "Yes" and "No, change it" in one row in Standard, stacked in Calm (tokens 6.0b) | Two columns: whole page left, card right; Calm one column |
| Trends (TR-1 to TR-4) | Preset buttons, test groups with pill and range text, no range bar (STORY-130) and no change line; TR-2 `type.hero` latest value above the chart (TR-2 only), beside it the same pills as that test's TR-1 row (range status with "Source deleted", plus "Unverified" when unverified), `space.2` after the unit and wrapping below when they do not fit, no range line there; chart in a card | Table and larger chart | Chart with legend card beside it |

The TR-2 chart sits on a `color.surface` plot area inside its card, because series colours were checked on `surface`.
Legend swatches keep the line patterns.

### 5.7 Doctor Mode

Structure, order, sizes and leaving are `doctor-mode.md` and the addendum, unchanged; v1.1 (OD-026). Layout C only:
cards are `surfaceContainer`, `radius.md`, no border; the Doctor pill (section 2); **no range line**; no tabs, FAB or
setting; it follows the saved palette and mode (it can be dark).

| 360 | 768 | 1280 |
|---|---|---|
| One card per value, stacked | Two columns of cards | Two card columns left, sticky "Emergency card" and disclaimer right |

States and keyboard as `doctor-mode.md`.

### 5.8 Emergency card and visit summary

| Screen | 360 | 768 | 1280 |
|---|---|---|---|
| EC-1 whose | One group, 72 px rows with initials, name, age, chevron | Column | Column |
| EC-2 card | Large title (name); one card per section (blood group `type.value`, allergies, conditions, medicines, contact); "Call <name>" filled; "Edit card" outlined | 44rem column | Two columns as emergency-card.md, DOM order unchanged |
| EC-3 edit, EC-4 about | Fields in groups per section; items as rows with "Remove"; snackbar undo | Column | Explanation card on the right |
| Visit summary (VS-1) | Sections on screen as cards; status as pills | Column | The sheet preview and all print output stay black on white, no groups, pills or range line |

The emergency card has no status colour, pill or range line; allergies are not red.

## 6. Flows and files

sign-in-and-invites, consent, public-pages, family-setup, calm-mode, documents-filters-search, upload-and-share,
value-review, trends, doctor-mode, emergency-card, visit-summary and slice5-6-addendum all take this file.

## 7. Design check per build PR

Screenshots in all four colour sets, Standard and Calm, at 360, 768 and 1280, and at 200% text; keyboard walk; axe.

## 8. Open points

- Lab values on Home, report values and Trends are not built yet; rows above apply when their stories build them.
- Forced-colors and the floating button at 200% zoom need a browser check (web-qa).

## 9. Token proposals (to the mobile-designer; not forked)

- W-C1: FAB shape and height: `radius.lg`, 56, 2 px `surface` edge, no shadow.
- W-C2: inset focus ring for rows in a group (design-manager finding 12), as in section 2.
- W-C3: tab pill sizes 64 x 32, Calm 72 x 40.
- W-C4: pill padding for Calm (6 x 14) and Doctor (8 x 16); word sizes as design-manager finding 3a.
