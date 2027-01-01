# Web flow: Calm Mode, Home, settings and shell (also holds the web-wide rules)

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/calm-mode.md` (CM-1 to CM-6, same copy and keys `m.calm.*`). Names: `docs/design/NAVIGATION.md` (sections 4 to 8). Tokens: `docs/design/tokens.md`. Web-only strings: prefix `w.calm.*` and `w.common.*`.
Stories: STORY-072 (AC-1 and AC-3 have web tests), STORY-073, STORY-074, STORY-028 (AC-6: 200% zoom, no horizontal scroll, axe clean), STORY-029 AC-2, STORY-013, STORY-068, STORY-087, STORY-088.

## Web-wide rules (every other web spec refers here)

### W-1 Widths and breakpoints
Three named widths, measured in CSS px of the viewport. Layout is chosen by width only, never by device type.

| Name | Range | Navigation | Page |
|---|---|---|---|
| 360 | 360 to 767 | Bottom bar (Standard 4 destinations, Calm 3), top bar with person button and account menu | One column, side padding `space.4` |
| 768 | 768 to 1279 | Left sidebar with words or icons only (NAVIGATION section 4, STORY-121, STORY-128): 11rem, icons 3.25rem (Calm: as wide as its longest word, about 11rem, icons about 5rem) | One column of up to 48rem, or two columns where a spec says so; side padding `space.4` |
| 1280 | 1280 and up | Left sidebar as at 768 | Page container `max-width: 80rem`, side padding `space.4` (tokens section 6), content may use two columns, text lines never longer than `38rem` (about 60 characters, tokens 5.2) |

Below 360: not supported by tokens (minimum 360); content still reflows to 320 px (WCAG reflow) without loss, but no layout is designed for it.
Zoom: rem units for type and widths, so 200% browser zoom of a 1280 window is a 640 px viewport and uses the 360 layout. Required result at 200%: no horizontal scroll (except the chart, see `trends.md`, and the tables that scroll inside a labelled region), no clipped text, no overlap, every function still works (WCAG 1.4.4, 1.4.10). The root font size is never set in px.

### W-2 Shell (landmarks)
`header` (banner): app name, person button "Showing: Asha (you)" (opens CM-4); Calm also has the "Settings" button. Settings is in More (Standard, below 768) and "Sign out" is the last row of Settings; from 768 both are in the account entry at the bottom of the sidebar (STORY-121, STORY-128). `nav` (aria-label "Main"): the destinations. `main`: the screen. `footer`: `disclaimer.footer` on every screen that shows lab values, the emergency card, Doctor Mode and the visit summary (NAVIGATION rule 7). A skip link "Skip to main content" is the first Tab stop (visible on focus). One `h1` per screen = the screen title from NAVIGATION section 3; `document.title` = "<screen title> - <app name>". If the heading holds a person's name, a report's kind or date, or health data, the tab uses a fixed word instead (the browser keeps tab titles in its history). On a route change focus moves to the `h1` (tabindex -1) so keyboard and screen-reader users start at the top of the new screen.

### W-3 Focus, keyboard, dialogs
- Tab order follows DOM order; DOM order equals reading order equals the mobile order. Columns are made with CSS grid; `order` and `position` are never used to reorder content.
- Visible focus on every interactive element: tokens section 6 (3 px `color.primary`, 2 px offset, 1 px surface gap). It is not clipped by `overflow: hidden`; sticky headers use `scroll-padding-top` equal to the header height (2.4.11).
- No keyboard trap. No single-key shortcuts (WCAG 2.1.4): the web adds none.
- Dialogs (native `dialog` with `showModal()` or equivalent): focus moves into the dialog (first control is never a destructive one), Tab and Shift+Tab stay inside, Escape closes (same as "Cancel", nothing changes), focus returns to the opener. The page behind is inert. `color.scrim` behind; one shadow `elevation.dialog` (tokens 6).
- Menus and sheets from mobile become: popover (person picker, account menu) at 768 and up, full-width dialog at 360.
- Hover is never the only way to reach something. Any content shown on hover or focus is dismissible with Escape, stays while the pointer is over it, and stays until dismissed (WCAG 1.4.13).
- Pointer targets: 48 px on every width (tokens 6; web uses the same minimum below 768 and keeps it above, so one set of components). Inline links inside sentences are exempt (WCAG 2.5.8 exception). Proposal: tokens add `size.target.pointer` = 40 for rows inside tables at 768 and up (T-4).

### W-4 Motion and time
Tokens section 7 apply. `@media (prefers-reduced-motion: reduce)`: every duration 0 ms, no fade longer than 100 ms; progress is words and numbers. Snackbar "Undo" (8 s on mobile): on web the auto-dismiss timer pauses while the pointer or focus is on the snackbar and while the tab is in the background; the message is also in a live region (`role="status"`); and the timer is 15 s, as for TalkBack on mobile (an 8 s limit is hard for keyboard users; WCAG 2.2.1). Reason: pending ADR check by react-developer; the number 15 follows the mobile spec's TalkBack figure.

### W-5 The six web states (how they differ from mobile)
- Offline: the web app stores no health data (ADR-006 item 8: no IndexedDB, Cache Storage or localStorage for records; in-memory only). What is on screen stays until the user leaves or reloads. Banner under the top bar, icon `cloud_off` plus words (`w.common.offlineBanner`): "Offline. This page needs a connection." Any control that needs the server is disabled with the reason line "Needs a connection" (`common.needsConnection`). A reload while offline shows the browser's own error page; the web app has no service worker in the MVP (proposal; react-developer to confirm in the ADR). The phrases "Available when online" and "Showing what is saved on this phone" are not used on web: nothing is saved here.
- Locked: the web has no app lock in the MVP (mobile calm-mode.md D3, STORY-078 Q13: recommendation "lock on Android only"). Applies instead: the Google session; when it cannot be renewed the person sees SI-5 "Sign in again". "Sign out" ends the session at once, and the browser keeps nothing of the records because none was stored. Doctor Mode on web has its own rule (`doctor-mode.md`).
- No permission: same matrix as mobile (NAVIGATION section 7): a control the person may not use is not rendered (not greyed), except in pickers, which list the person disabled with a reason line.
- Loading: words ("Loading reports...") in the place of the content; static under reduced motion; no spinner-only state. Each region loads on its own so one failure does not blank the page.
- Error: `common.loadFailed` with "Try again" in the failed region only.
- Empty: the same empty texts as mobile.

### W-5b Third-party scripts
The Google sign-in script loads only on SI-1 and SI-2, and on the public pages only after the person presses "Continue with Google". No other third-party request is made by any page (no fonts, analytics or maps). Reason: opening a page must not tell a third party about the visit.

### W-6 Words
Same glossary as NAVIGATION section 2. Where mobile says "this phone" the web says "this browser" or says nothing. The button is "Show Doctor" on web as on Android (REQ-027; design-manager ruling); the screen it opens is titled "Doctor Mode" on both. Web has no camera scan, no app lock, no offline copy, no share-to-app, no update banner (STORY-089 is the Android APK; the web updates when the page loads).

## Shell layout

### Standard mode

| Width | Shell |
|---|---|
| 360 | Top bar: app name, "Showing: Asha (you)" (hidden when the family has one person), "Account". Bottom bar: Home, Reports, Trends, More (icons `home`, `description`, `show_chart`, `more_horiz`, each with its word, 56 px high; the "More" tab opens a page listing Family, Activity, Trash (not before S6-B5, v1.1), Settings, Help and about, 56 px rows, per NAVIGATION). "Add a report" is an extended button fixed bottom right above the bar on Home and Reports, for roles who may add; at 200% zoom it stays reachable and never covers the last content line (content has bottom padding equal to the button height + `space.4`) |
| 768 | Left sidebar (words beside icons, or icons only; account at the bottom): Home, Reports, Trends, Family, Activity (STORY-128; before it More, which expands in place to Family, Activity, Trash (not before S6-B5, v1.1), Settings; "About and disclaimer" is a row inside Settings, not in the rail, as a disclosure button with `aria-expanded`). Top bar holds the person button. "Add a report" is a filled button at the right of the page heading row, not floating |
| 1280 | As 768; the page container is 80rem and Home uses two columns (below) |

### Calm Mode (three tabs only, REQ-027)

| Width | Shell |
|---|---|
| 360 | As mobile: a filled "Show Doctor" button, 72 px, full width, pinned above a bottom bar with three tabs (Home, Reports, Trends; 72 px high, icon 32 px, `type.calm.label`). Top bar: title and "Settings" (icon `settings`, word under it) |
| 768 | Left sidebar with the three tabs (72 px rows), words or icons only, the account at the bottom, the filled "Show Doctor" button (72 px high) at the top of the rail above the tabs, so it is always in view without scrolling. "Settings" in the top bar as on mobile |
| 1280 | As 768; content column up to 56rem (`type.calm.*` makes lines longer in characters, so the 38rem text limit is relaxed to 44rem for body text). No fourth tab, no drawer, no hover-only controls |

At 200% zoom (viewport about 640 px at a 1280 window) Calm uses the 360 layout. The mobile open item D4 (chrome plus Show Doctor button at 200% font can reach about 300 px of a 640 px tall viewport) applies even more on a laptop at 200% zoom (about 360 px tall viewport): proposal: below 480 px viewport height the "Show Doctor" button is not pinned; it sits at the top of the Home, Reports and Trends content instead (still first in Tab order after the person button). To test in a browser at 200% on a 1366 x 768 laptop.

#### Large text (S4-2, STORY-073 AC-3; team lead option B, 20 Dec 2026; same behaviour as Android, see "Shell: large text and icons" in `docs/design/mobile/calm-mode.md`)
Problem: at 200% text, Home, Reports and Trends cannot sit side by side in a 360 px bar. They were split mid-word and the pinned bar grew to 165 px and covered the end of the page. Decision: when the words would not fit, the tabs are no longer pinned. They become three full-width rows at the top of the page, first in Tab order after "Settings", the same pattern as "Show Doctor" below 480 px height. This replaces "labels wrap" in the paragraph above. No word is ever split, in any mode.

**Text unit (tu).** 1 tu = 16 px times the person's text size (browser text-size setting; Android: 16 dp times font scale). Browser zoom does not change a tu, it changes the viewport width in px. Reason: web and Android then flip at the same text size.

**Trigger (CSS only).** Rows are used when the page is narrower than 48 rem and at least one of these holds:
- Width: the page is narrower than **20 tu**: `@container calm (inline-size < 20rem)`, with `.calm { container: calm / inline-size }`. At 360 px that means a text size above 112.5% (Android font scale 1.15 and up).
- Height: the page is shorter than **30 tu**: `@media (max-height: 30em)` (480 px at 100%, the limit of the approved "Show Doctor" rule). This covers a laptop at 200% zoom (about 360 px tall).
Otherwise: bottom bar below 48 rem, rail from 48 rem (below). Both the rail and the rows use `@container calm`, so `@media (min-width: 48rem)` in `styles.css` becomes `@container calm (inline-size >= 48rem)`. Reason: media-query `rem` ignores the page's root font size, a container query does not, so a test that sets the root size gets the same result as a person who sets the browser text size.
Why 20: "Reports" in bold `type.calm.label` was estimated at 4.5 em. Measured in Chromium by design-manager on 20 Dec 2026, it is about 3.7 em (74.5 px at 100%, 149 px at 200%), so the 4.5 em sum below is a safe upper bound; Firefox and WebKit are still to measure. Three cells need 3 x (4.5 x 20 px x s + 16 px) = 270 px x s + 48 px, which is under 20 x 16 px x s for every s of 1 and above (about 318 px at s = 1, 588 px at s = 2 against 320 and 640 px).
The two limits are layout constants, not tokens. Proposal to the mobile-designer: list them in tokens section 6 as `layout.calm.rowsWidth` = 20 tu and `layout.calm.rowsHeight` = 30 tu.

**How a test forces it** (Playwright, Chromium, Firefox and WebKit):
- Width: viewport 360 x 800 plus `document.documentElement.style.fontSize = '125%'` or `'200%'` gives rows (18 and 11.25 rem). At `'100%'` and `'110%'` it gives the bar (22.5 and 20.45 rem). 320 x 800 at 100% gives the bar (exactly 20 rem); 319 x 800 gives rows.
- Height: viewport 360 x 479 gives rows, 360 x 481 the bar. Height uses `em` of the browser default, so a root override does not move it; use the viewport size.
- Wide: 768 x 800 at 100% gives the rail. 768 x 800 at `'200%'` gives the bar: 768 / 32 = 24 rem is neither under 20 rem (rows) nor 48 rem or more (rail), and "Reports" (about 150 px) fits a 256 px cell. It is never a rail.
- In every case, for widths 320, 360, 480, 640, 767, 768 and 1280 and root sizes 100, 125, 150, 200 and 300 percent: (1) each tab label's text is on one line (`range.getClientRects().length === 1`), so no word is split; (2) up to 200 percent, no label is clipped (`scrollWidth <= clientWidth`); at 300 percent clipping is allowed, see "Supported range" below; (3) in bar mode the last line of main ends above the bar's top edge at maximum scroll; in rows mode `getComputedStyle(nav).position` is not `fixed`; (4) exactly one link has `aria-current="page"`; (5) the Tab order below.

**Never split a word.** On `.calm-tab-link`, in every mode: remove `overflow-wrap: anywhere` (`styles.css:198`); use `overflow-wrap: normal; word-break: keep-all; hyphens: none`. The three words never wrap. If a Hindi label (v1.1) has several words it may break between words only. The 20 tu limit is for the English words; measure the Hindi words before v1.1.

**Rows layout.** Same `nav` (aria-label "Main"), same DOM; only CSS changes. Matches the Android rows (same order, sizes and marker):
| Part | Value |
|---|---|
| List | `position: static` (not fixed, not sticky); column; `gap: space.2` (8); padding `space.2` above, `space.4` below, `space.4` at the sides; no top border, no shadow |
| Row | the whole `a` is the target; full width; `min-height: 72px`, grows with the text, never a fixed height; flex row, `align-items: center`; padding `space.2` block, `space.4` inline; `border-radius: radius.lg` (16); `box-sizing: border-box` |
| Order, start to end | icon 32 px (`home`, `description`, `bar_chart`; `aria-hidden`; Trends is `bar_chart`, not `show_chart`, in the bar, rail and rows, so it is the same picture as Android I3), `space.4` gap, word (`flex: 1`, `min-width: 0`, start aligned), `space.3` gap, marker box 24 px |
| Word | `type.calm.label` (20 px, line 28 px, in rem); weight 500, current 700; `color.on-surface` |
| Not current | fill transparent, border 1 px `color.outline` (at least 3:1 in all four sets, tokens appendix A; `outline-variant` is not; Android uses `outline` too, design-manager 20 Dec 2026); marker box empty so words line up |
| Current (`aria-current="page"`) | fill `color.primary-container`, word and icon `color.on-primary-container`, weight 700, no border (the 1 px border is replaced by 1 px of padding so the row does not move), marker `check` 24 px. Selection is fill, bold word and tick together, never colour alone. Screen readers: "current page" |
| Focus ring | tokens section 6: 3 px `color.primary`, 2 px offset, 1 px `color.surface` gap, solid, follows the radius. With the 8 px gap the ring (5 px out) never touches its neighbour's. No `overflow: hidden` on the list and nothing sticky, so a focused row is never covered (2.4.11) |
| Hover, press | state layer 8 and 12 percent of `color.on-surface`; no motion (`motion.instant`, none under reduced motion) |
| Forced colours | row border `ButtonText`; current row `Highlight` fill and `HighlightText`, bold and tick kept |
Under the list the page is as before. The bar's `padding-bottom: 88px` on `.calm-main` goes in rows mode (main gets `space.6`). In bar mode main's bottom padding is the real bar height plus `space.4`, not a guess: `--calm-bar-h: max(72px, 2 x space.2 + 32px + space.1 + 1.75rem)` (the label is one line, so the bar is about 108 px at 200% text).

**Wide screens (48 rem and up).** The sidebar (STORY-121, 1 Jan 2027; this replaces the rail of 14 rem) stays at any text size. Its width is that of its longest row, so it grows with the text: about 180 px at 100%, 81 px with icons only; rows 72 px or more, icon then word, same colours and marker as the rows, `space.2` gap, `space.3` at the sides, the focus ring inside the row. With icons only the current row has a 3 px ring in place of the tick. The button "Hide words" stands above the tabs and the account below them, 72 px each; in a short window only the tabs scroll. Rows are never used in the rail; the height rule does not apply to it (three rows of 72 px fit in 360 px). At 200% and 300% on a 1280 px window the page is 40 rem and about 26.7 rem: under 48 rem but not under 20 rem, so the bar is used, and the words fit its cells (about 150 px and 220 px in a 426 px cell, measured).

**Supported range (design-manager, 20 Dec 2026).** Text up to 200 percent at any width from 320 px is supported in full: no word is split and no tab word is clipped (measured in Chromium: at 200% "Reports" needs 149 px and a row gives it 166 px at 320 and 206 px at 360). Above 200 percent the shell is best effort, as the rest of the page already is (at 300% on 320 px the page title wraps inside words through the page-wide `overflow-wrap: anywhere`; "Settings" no longer does, see "Top bar" below). There, a tab word stays on one line and may be clipped at its end (measured: from 250% at 320 px, from 300% at 360 px). The rows are not changed for it: no stacked layout and no dropping the tick. Reason: WCAG 1.4.4 asks for 200%, Android stops at font scale 2.0, and a second row layout adds a third mode for a size the rest of the page does not support either.

**Top bar: the person button and "Settings" (S5-A9 review, 22 Dec 2026).** They sit side by side only while both fit on one line at their full width; otherwise "Settings" goes to its own line under the person button, at the end. "Settings" is never split inside a word (the page-wide `overflow-wrap: anywhere` is undone on it; a label of several words wraps only between words) and is 64 px tall (`size.target.calm`); the person button keeps 56 px. At 360 px "Showing: <name> (you)" usually needs its own line, so the two are stacked there at 100% and at 200%. Above 200% the word stays on one line and, if it is wider than the bar, its end is clipped, as the tabs; the page never scrolls sideways. Test: `e2e/web/STORY-073-calm-bar-settings.spec.ts`.

**Tab and reading order, every mode and width.** The nav is before main in the DOM, so Tab order is: skip link, the person button (top bar, S5-B4; only when two or more people can be chosen), "Settings" (top bar), Home, Reports, Trends, then main (the offline banner is not focusable; then the "not saved" line and the "person gone" message, and the content). The bar is fixed at the bottom visually but stays before main in the DOM; that is the known mismatch, accepted by design-manager for pinned controls. The tabs are links, not a `tablist`: Tab moves between them, arrow keys do nothing, Enter opens the entry and focus goes to the new `h1` (W-2). Android shows the same order at large text (Settings, tabs, person button). At normal scale Android keeps its approved order, with the bottom tabs last, because TalkBack follows the screen; this is an accepted platform difference (design-manager, 20 Dec 2026).

**States.** The rows are shown in every state of the tab content (loading, error, offline, empty), so a failed tab can be left. The offline banner is directly under the top bar and the rows come under it, as on Android. Loading and error appear inside main only.

**Accepted cost.** In rows mode the tabs scroll away; to change tab a person scrolls up or presses Shift+Tab. No "back to top" button is added (desktop adds no feature).

**Show Doctor, slice 7 (decided by the team lead, 20 Dec 2026).** "Show Doctor" comes after the three tabs in Tab order at every width, as on Android; it is no longer the second Tab stop of the older rule. Its place next to the person button is set in the slice 7 spec.

## Screens

### CM-1 How would you like the app to look?
Scale rule (owner decision of 20 Dec 2026, option B): every screen a person sees before they have chosen a look (SI-1 to SI-6, consent at first join CN-1 to CN-4, and this screen CM-1 itself) uses the STANDARD scale (`type.body` 18 px, Standard type tokens, 56 px main buttons). The Calm scale (`type.calm.*`, 64 px buttons) starts only after the person chooses Calm here. Public pages follow the same rule: Standard unless a signed-in person with Calm set is reading them. Two choice cards, same copy, same "Selected" word plus tick. Real radio group (two radios in one `fieldset` with legend = the title); the whole card is the label so the target is the card. Cards: 360 stacked, 768 and 1280 side by side (each at least 12rem tall). Pictures are drawn UI shapes with empty `alt=""` (the words beside them carry the meaning). Main "Continue" disabled-looking with `aria-disabled` and the reason line "Choose one to continue". From Settings: current choice selected, button "Save". Applied at once, no reload (STORY-072 AC-3); stored on the account.

Build-ready details (slice 4, S4-1, STORY-072 AC1-6; mirrors mobile CM-1, keys `calm.look.*`):
- **Sizes (OD-023, AC1).** Standard: `type.body`, `size.targetMain` "Continue", cards at least 12rem tall, even for a person who chose Calm in another browser. One exception (STORY-129): the words of the Calm card have Calm's real size (`type.calm.title`, `type.calm.body`), so the card shows what it offers. Opened from Settings it uses the look the person has now.
- **When it appears (AC1, AC4).** After FS-1 on the first sign-in, only if the account has no saved look. In a second browser the saved look is applied and CM-1 is skipped. It cannot be skipped: no "Skip", no link out; the browser Back button returns to the same page (FS-1 is done and not shown again). It is shown without the shell navigation (nothing to go to yet).
- **Order and Tab order.** `h1` "How would you like the app to look?"; the radio group (one Tab stop, arrow keys move and select) with, per card, the picture, the name ("Calm (simple, large)" or "Standard") and one sentence: Calm "Three big buttons and large writing." (`calm.look.calm.hint`), Standard "More on each screen, normal-size writing." (`calm.look.standard.hint`); the line "You can change this later in Settings."; reason line "Choose one to continue" (`aria-describedby` of "Continue"); "Continue" (`aria-disabled` until a choice). No radio is checked at first. Focus on arrival: the `h1`. Ring as W-3.
- **Own account only (AC6).** The page only ever changes the signed-in person's own look; no control sets another person's look and the owner sees nothing extra.
- **Saving, offline, no stored copy.** "Continue" shows "Saving..." and is `aria-disabled`. The web keeps nothing in the browser (OD-007), so on a failed save or offline the chosen look still applies in this tab at once, the person goes on, and the save is retried while the tab is open, with no error message (STORY-072 edge cases); a reload before a successful save asks again.
- **From Settings (AC3, AC5).** Row "How the app looks" with the current look as a sub-line ("Calm" or "Standard"). Choosing the other look and "Save" switches the layout at once and returns to Home, no sign-out; switching back restores the earlier layout.
- **Six states.** Empty, loading: not applicable (both choices are local). Error and offline: as Saving. Locked: not applicable on web. No permission: every role chooses their own look. At 200% zoom the cards stack (360 layout) and "Continue" follows the text and stays reachable by Tab.

### Shell, slice 4 (S4-2, STORY-073 AC1, 3, 4; mirrors mobile; keys `calm.tab.home|reports|trends`)
The Calm shell is exactly three entries, Home, Reports and Trends, each with icon and word (72 px tall: bottom bar at 360, sidebar rows at 768 and up, where the button "Hide words" and the account stand above and below them, outside the navigation), and no fourth entry, no drawer and no More. Calm reaches Settings through the "Settings" button in the top bar. Until slice 5 builds their content the entries show empty states in Calm type, under the person button: **Home** "No results yet" with the disclaimer footer; **Reports** "No reports yet" (Viewers: "Ask your family to add one"); **Trends** "No results yet" (as TR-1). The selected entry has `aria-current="page"`; the filled pill and bold word show it. "Show Doctor" and the Emergency card entry are not shown in slice 4 (not greyed); they arrive with Doctor Mode in slice 7 and with STORY-051 (S4-Q2 option A; STORY-073 AC2 and AC5). The web has no offline copy: offline, what is on screen stays and anything needing the server shows "Needs a connection"; a load failure shows one large "Try again" in the failed region. Tab order at every width and text size: skip link, "Settings", the three entries, main. At large text the entries become rows and no word is split (AC3): see "Large text" below.

### CM-2 Lock the app?
Not shown on web. Setup order on web: CN-1 to CN-4, FS-1, CM-1, Home. Settings has no "Lock the app" row. The Android-only step is skipped silently, with no placeholder text.

### CM-3 Home (both modes)
Region order as mobile (person button; Show Doctor button; "Emergency card" button; "Values to check" card, only while a value waits; "Out of range"; "Latest results"; Standard: "Visit summary" row, "Medicines" card; "Add a report"; disclaimer footer). Calm shows sections 5 and 6 plus the "Values to check" card and the buttons; no "Visit summary" row: a text link "Print visit summary" at the end. The person button's room is kept, and what arrives later follows NAVIGATION rule 11. "Values to check" is above the results because below them it was several screens down and nothing near the top said that a value waits (OD-046). Home knows the new count before it is drawn. v1.1, if the family finds the card heavy: a shorter line.

| Width | Layout |
|---|---|
| 360 | One column of cards. Cards: test name, value (36 px, Calm 44 px), unit, status triple (icon, colour, word), "Report range 150 to 199 mg/dL", date, change line "Up 12 since 14 Jun 2026", "See on report" text button |
| 768 | Cards in a 2-column grid (`repeat(auto-fill, minmax(20rem, 1fr))`), still in the mobile order, left to right then down. Show Doctor button inline above the grid (Standard) or in the rail (Calm) |
| 1280 | Standard, two columns: left (about 2/3) holds the title, "Show Doctor", "Emergency card" and the results with cards in a 2-column grid; right (about 1/3) holds "Values to check", level with the top of the summary. DOM and focus order = the mobile order, so the check card comes before the results. Calm: one column, the mobile order |

Card = one link to the trend (TR-2), as mobile; "See on report" is a separate 48 px text button inside the card, so a card holds two Tab stops (name link, then See on report). The card has `aria-label` text built from "<test> <value> <unit>, <status word>, report range <low> to <high>, <date>" (STORY-074 AC-3).

### CM-4 Whose reports?
Popover at 768 and up, full-width dialog at 360. List of people (initials circle, a real text, plus full name and age), rows 72 px (Calm) or 56 px. Own person first, "(you)". The choice is stored in the account, not in browser storage (nothing else is kept in the browser). Selecting closes the popover and returns focus to the person button. Offline: other rows are disabled with "Needs a connection" (see `docs/design/contracts/S5-B4.md`, which also fixes the ids and states).

### CM-5 Settings
Rows (72 px, icon plus words), same order as mobile except: no "Lock the app", no sub-line about removing the saved copy on "Sign out". Rows: How the app looks (the screen also holds colours and light or dark, `appearance.md`), Your privacy, Download my data, Leave the family, Delete my account, About and disclaimer, Trash (not before S6-B5, v1.1; then Calm Settings includes Trash, as mobile), Sign out. Standard Settings ends with "Sign out" too. At 768 and up the list is one 38rem column on the left of the page; at 1280 the right side shows nothing (no preview panel: it would be a feature). "Sign out" has no confirmation (same rule as mobile); afterwards SI-1 shows "You signed out." (`w.calm.signedOut`).

### CM-6 Locked
Does not exist on web (see W-5).

### Banners
Offline banner (W-5). Update banner: none on web. Removed or signed out: SI-5 and SI-6 web copy (see `sign-in-and-invites.md`).

## Keyboard flow and focus order (Home)
Skip link, header (person button; "Settings" in Calm), nav (rail or bottom bar), then main in DOM order: h1 "Home", Show Doctor button, "Emergency card" button, "Values to check" button, each card (name link, See on report), "Visit summary" link, "Add a report", footer. In Calm at 360 the pinned Show Doctor button and bottom bar come last in the DOM but are visually fixed; that is a known mismatch between order and position, accepted by mobile as well; approved by design-manager (calm-mode review 2, for both platforms): render the pinned button first in the DOM (right after the person button), because it is the one main action and a keyboard user should reach it in two Tab presses. Same on mobile web when the button is pinned. Amendment (S4-2, large text): the Calm navigation is before main in the DOM in every mode, as in "Large text" below.

Escape closes popovers and dialogs. Arrow keys move inside the radio groups and the account menu (menu pattern: Enter or Down arrow opens, Up and Down move, Escape closes and returns focus). No other shortcuts.

## States (Home and shell)

| State | Behaviour |
|---|---|
| Empty | Home with no values: "No results yet" and, for those who may add, "Add a report". Reports empty: "No reports yet" (Viewers: "Ask your family to add one") |
| Loading | Show Doctor, the Emergency card button and the navigation are usable at once. Below the Emergency card button, one line "Loading results..." and nothing to press until the summary, the count and "who may add" have each answered or failed; then all are drawn together, "Add a report" and the drop area included (NAVIGATION rule 11). There is no cached copy to draw first. |
| Error | "Try again" in the failed section only, message `common.loadFailed`. Session failure: SI-5 |
| Offline | W-5. Show Doctor, Emergency card, Visit summary, Add a report all show "Needs a connection" and are disabled with the reason (unlike Android, where the own person opens from the saved copy) |
| Locked | Not applicable (W-5) |
| No permission | As mobile: Viewer has no "Add a report", no "Values to check"; Member on another person has no Add, no Values to check, no Edit. Show Doctor, Emergency card, Trends shown to every role |

## Zoom, motion
200% zoom: described in W-1. Cards do not use fixed heights. The Calm sizes are in rem. Reduced motion: switching Calm and Standard is an instant swap. Colours and light or dark follow the choice on "How the app looks" (`appearance.md`); "Same as device" follows `prefers-color-scheme`. Forced-colors mode: borders and icons use system colours; status still has icon and word, including `status.noRange` ("No range on report") with the icon, colour and chart marker the tokens define for it.

## Open points
- Calm Mode on web: yes. App lock on web: no (OD-004, decided; the web uses the 10 minute idle sign-out in Doctor Mode only).
- Pinned Show Doctor button below 480 px viewport height: needs a browser test at 200% zoom.
- Large text (S4-2): measure "Reports" (bold, `type.calm.label`) in Firefox and WebKit (Chromium measured about 3.7 em, under the 4.5 em bound behind 20 tu); confirm that `container-type: inline-size` on `.calm` leaves the fixed bar anchored to the viewport (if not, put the container on an ancestor of the shell or fall back to `@media (max-width: 20em)`); Hindi label widths before v1.1.
