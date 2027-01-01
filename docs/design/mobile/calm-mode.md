# Flow: Calm Mode, Home, settings, lock screen and shell

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names and depth map: `docs/design/NAVIGATION.md` sections 4 to 6. Tokens: `docs/design/tokens.md` (Calm scale `type.calm.*`, `size.target.calm` 64, tabs 72 dp). Key prefix `m.calm.*`.

Purpose: a 70-year-old first-time user sees only three tabs and one big "Show Doctor" button, with no admin clutter. This file also defines the Home screen (both modes), setup choices, Settings, the lock screen and shell banners, since they decide how Calm Mode behaves.

Stories: STORY-072 (choose and switch), STORY-073 (shell), STORY-074 (status component), STORY-078 (app lock), STORY-080 (offline and wipe), STORY-089 (update banner), STORY-028 (summary on Home), STORY-013 (values to check entry), STORY-029 AC-6 (Show Doctor from Calm).

## Screens

| ID | Title | One main action |
|---|---|---|
| CM-1 | How would you like the app to look? | Continue |
| CM-2 | Lock the app? | Turn on lock |
| CM-3 | Home | Show Doctor (on every tab) |
| CM-4 | Whose reports? (sheet) | pick a person |
| CM-5 | Settings | none (list) |
| CM-6 | Locked | Unlock |

### CM-1 How would you like the app to look? (setup step; also Settings, How the app looks)
Two large choice cards (each at least 120 dp tall, `radius.lg`, `color.outline` border, 2 dp `color.primary` when selected, and a tick icon plus the word "Selected" so selection is not by colour): "Calm (simple, large)" and "Standard". Each shows a picture: a drawn mock of the three-tab screen and of the four-tab screen, built from UI shapes with no text inside the image (the words are real text beside it). No default is selected (STORY-072 AC-1). Main "Continue", disabled until one is chosen, reason line "Choose one to continue". A line "You can change this later in Settings."
Behaviour: saved on the account and applied at once; no restart; works offline and syncs later (STORY-072). Switching back restores the previous layout. From Settings the same screen opens with the current choice selected and button "Save". Keys `m.calm.look.*` (catalogue `calm.look.*`).
Build-ready details (slice 4, S4-1, STORY-072 AC1-6):
- **Sizes (OD-023, AC1).** The setup step is shown in Standard: `type.*`, `size.target.main` main button, choice cards 120 dp or taller. One exception (STORY-129): the words of the Calm card have Calm's real size (`type.calm.title`, `type.calm.body`), so the card shows what it offers. Nothing else in it uses `type.calm.*`, even for a person who has chosen Calm on another device. Opened from Settings, it uses the sizes of the look the person has now.
- **When it appears (AC1, AC4).** After FS-1 on the first launch after joining, only if the account has no saved look yet. On a second phone or browser the saved look is applied and CM-1 is skipped. The step cannot be skipped and has no Back to FS-1 (FS-1 is done); the system Back key leaves the app.
- **Order on screen.** Title "How would you like the app to look?"; the two cards, each a radio row with the picture, the name ("Calm (simple, large)" or "Standard") and one plain sentence: Calm "Three big buttons and large writing." (`calm.look.calm.hint`), Standard "More on each screen, normal-size writing." (`calm.look.standard.hint`); the line "You can change this later in Settings."; the reason line "Choose one to continue"; "Continue" pinned at the bottom.
- **Pictures.** Drawn from shapes in the app, no words inside them; empty `contentDescription`, because the sentence beside each picture says what it is.
- **Own account only (AC6).** The screen only ever changes the signed-in person's own look. No control anywhere sets another person's look; the owner sees nothing extra. A save the server refuses (another account, or a value other than the two) cannot be reached from this UI.
- **Saving.** Button shows "Saving..." and is not tappable. If the save fails or the phone is offline, the chosen look still applies at once on this phone, the person goes on, and the save retries later with no error message (STORY-072 edge cases).
- The Settings form of this screen is titled "How the app looks" and also holds Colours and Mode (`../appearance.md`, STORY-102).
- **From Settings (AC3, AC5).** Row "How the app looks" with the current look as a sub-line ("Calm" or "Standard"). In Calm: Home, Settings icon, "How the app looks" is two taps. Choosing the other look and "Save" switches the layout at once and returns to Home, with no sign-out; switching back restores the earlier layout.
- **States.** Empty and loading: not applicable (both choices are local). Error and offline: as Saving. Locked: lock screen first (Settings only; setup has no lock yet). No permission: every role chooses their own look.
- **Accessibility.** The two cards are one radio group (one focus stop, arrow between them); TalkBack reads "Calm (simple, large), radio button, not selected, 1 of 2. Three big buttons and large writing."; title announced first; each card is the whole 120 dp touch target. Focus order: title, cards, line, reason, Continue.

### CM-2 Lock the app? (setup step; B-Q18 pending)
Body "Ask for your fingerprint, face or phone PIN when you open the app after 5 minutes away." Main "Turn on lock" (system biometric prompt confirms); secondary "Not now". Recommendation (pending B-Q18): on by default when the phone has a screen lock; if the phone has no screen lock: "Your phone needs a screen lock first" with "Open phone settings" (STORY-078 AC-6) and "Not now". Turning lock off later in Settings asks the person to unlock first (STORY-078 AC-7).

### CM-3 Home (both modes; main region differences below)
Top bar: title "Home", Settings icon button (Calm) or nothing extra (Standard, where Settings is under More). Region order:
1. Person button "Showing: Asha (you)" (56 dp; opens CM-4). Its room is kept from the first draw and stays empty when the family has one person. Messages about the person choice stand below the Emergency card button (NAVIGATION rule 11).
2. Show Doctor button (standard: inline, 72 dp; Calm: pinned above the tab bar, see shell).
3. "Emergency card" button (outlined, 64 dp, icon emergency): EC-1/EC-2. Right after Show Doctor, above everything that arrives after loading; it is drawn at once and never waits (design-manager, 23 Dec 2026).
4. "Values to check" card, "<n> values to check" with main-style outlined button "Check them" (VR-1). Above the results, only while a value waits (OD-046: below the results it was several screens down and nothing near the top said that a value waits). Only for people who may confirm (STORY-013 edge): hidden for Viewers and for Members on other people. Calm: shown only when the user is on a person they may confirm. Home knows the new count before it is drawn, so it does not show and then go (the one exception, on the web, and the "Try again" box: NAVIGATION, Home region order; v1.1: a shorter line, if the family finds the card heavy).
5. "Out of range" section first (STORY-028): cards, each: test name (`type.calm.title`), value (`type.calm.value`, 44 sp), unit, then the status triple (icon 32 dp + colour + word, e.g. arrow_upward "High"), then "Report range 150 to 199 mg/dL", date. Tap opens the trend (TR-2). Under it the "See on report" text button (min 48 dp).
6. "Latest results" (key values, same card, "In range" with check_circle). Calm shows only sections 5 and 6 of the summary.
7. Standard only: "Visit summary" row, "Medicines" card, extended button "Add a report". Calm: "Add a report" appears as an outlined 64 dp button at the bottom when the role permits (STORY-073 permissions), "Print visit summary" as a text link at the very end (level 2).
8. Disclaimer footer (`disclaimer.footer`).
Change since last test uses words: "Up 12 since 14 Jun 2026" with an arrow icon, never "better" or "worse" (STORY-028 AC-2). First value: "First result".
Keys `m.calm.home.*`.

### Shell (Calm Mode)
Slice 4 (S4-2, STORY-073 AC1, 3, 4 and the empty, error and offline states): the shell is exactly three tabs, Home, Reports, Trends, each with icon and word, 72 dp tall, no fourth tab or drawer (AC1 says three, so it is not cut to two). Until slice 5 builds their content the tabs show their empty states in Calm type, each under the person button. **Home**: "No results yet", the disclaimer footer, and the Settings button in the top bar, icon plus the word "Settings" (ui.md: every icon labelled; Calm reaches Settings there; there is no More tab). **Reports**: "No reports yet" (Viewers: "Ask your family to add one"). **Trends**: "No results yet" (as TR-1). Offline: own person from the saved copy, others "Available when online". Load failure: one large "Try again". "Show Doctor" and the Emergency card entry are not shown in slice 4 (not greyed: a big button that does nothing would stop a first-time user); they arrive with Doctor Mode in slice 7 and with STORY-051 (S4-Q2 option A; STORY-073 AC2 and AC5). Until then the chrome is top bar 56 plus tabs 72 dp. Selected tab is announced "selected". Keys `calm.tab.home|reports|trends`. At large font scale the tabs become rows at the top of the content and no word is ever split or cut off (AC3): see "Shell: large text and icons" below, which replaces the wrapping described in this paragraph and the next.
Bottom: Show Doctor button (72 dp, full width, filled, icon stethoscope, text "Show Doctor", `type.calm.label`), then tab bar (72 dp tall, three tabs Home, Reports, Trends, icon 32 dp plus `type.calm.label` under it; selected tab: `color.primaryContainer` pill and the TalkBack state "selected"). No drawer, no fourth tab, no floating buttons. At large font scale the bottom tab bar is not drawn (see "Shell: large text and icons"). Fixed chrome total at normal font scale, 360 x 640 dp: top bar 56 + Show Doctor 72 + tabs 72 = 200 dp; content scrolls in the remaining space.

### CM-4 Whose reports? (sheet)
List of people, own person first marked "(you)", each row 72 dp with name and age. Calm shows photo-less initials in a circle plus the full name (initials image has no text baked in: the initials are real text). Picking sets the person for all three tabs and for Show Doctor. Offline: other people are disabled with the reason "Needs a connection" (`contracts/S5-B4.md`).

### CM-5 Settings (level 2 in both looks; Standard reaches it from More, which also holds Family, Activity and Trash)
Plain list, 72 dp rows, each icon + words: "How the app looks" (CM-1), "Lock the app" (switch with words On/Off), "Your privacy" (CN-5), "Download my data" (CN-6), "Leave the family" (FS-9), "Delete my account" (CN-7), "About and disclaimer" (CN-4 text), "Sign out". Calm Settings does not list Family or Activity (STORY-068). Calm Settings has a row "Trash" (icon delete), because STORY-081 puts Trash in settings and not in the three tabs; its placement spec is SC-1 in `secondary-screens.md`.
"Sign out" is the last row in both looks, and is on no other screen of the signed-in app (the consent and "Please read" steps and the page for an account that is being deleted keep their own).
Sign out: no "are you sure": it signs out at once and wipes the local copy; the sign-in screen then explains "You signed out. Your saved copy was removed from this phone." Because sign-out loses the offline copy, the row has a sub-line "Removes the saved copy from this phone".

### CM-6 Locked
Full screen on `color.surface`, nothing from the app drawn behind it, window marked secure. Title "Locked", one line "Use your fingerprint, face or phone PIN.", main button "Unlock" (follows the chosen look: 64 dp in Calm, 56 dp in Standard; before a look exists, which is the case today, Standard 56 dp and `type.*` sizes; opens the system prompt allowing device credential). Cancelling stays on this screen. No other control and no health text. Cold start with lock on shows this first (STORY-078 AC-2). Triggers: returning after 5 minutes in the background. Doctor Mode never shows it while open; leaving Doctor Mode asks for this unlock and Doctor Mode closes here after 10 minutes untouched (OD-004, decided 19 Dec 2026).

## Shell banners (both modes)
- Offline banner: below the top bar, `color.primaryContainer`, icon cloud_off, words "Offline. Showing what is saved on this phone." Never icon only.
- Update banner (STORY-089): at the top of Home, "Update available: version 1.4.0" with button "Download" (opens the release page in the browser, system asks to allow install); "Not now" dismisses until a newer version. Calm: the button is 64 dp. It is drawn only if the offer was known before Home was drawn; found later, it waits until Home is opened again or the app returns to the front (NAVIGATION rule 11).
- Removed or signed out: SI-5 and SI-6.

## States (all six; Home and shell)

| State | Behaviour |
|---|---|
| Empty | Home with no values: "No results yet" and, for people who may add, the "Add a report" button. Reports tab empty: "No reports yet" (Viewers: "Ask your family to add one"). Offline with nothing saved: "Nothing saved on this phone yet" |
| Loading | Show Doctor, the Emergency card button and the tabs are usable at once. Below the Emergency card button, one line "Loading results..." and nothing to press until the summary, the count and "who may add" have each answered or failed; then all are drawn together (NAVIGATION rule 11). |
| Error | One large "Try again" button in the failed section; other sections keep working. Message `common.loadFailed` |
| Offline | Banner as above. Own person from cache. Other people: "Needs a connection" in the person sheet (row disabled; see `contracts/S5-B4.md`) and "Available when online" on their cards. Show Doctor for own person works; for another person "Needs a connection" (STORY-029 AC-7) |
| Locked | CM-6; deep links wait behind it |
| No permission | Viewer: no "Add a report", no "Values to check". Member on another person: no Add, no Values to check, Edit hidden. Owner and Caregiver: all. Show Doctor, Emergency card and Trends are shown to every role |

## Calm Mode specifics (summary)
Three tabs only; Show Doctor on every tab; `type.calm.*` (body 22 sp, label 20 sp, value 44 sp); 64 dp buttons; words next to every icon; one task per screen; max three levels (NAVIGATION section 5); no gesture-only action (swipe actions have a button; charts scroll with Earlier and Later buttons); undo snackbar 8 s with a 64 dp Undo button; no bulk import, no family admin.

## Accessibility
TalkBack: tabs read "Home, tab, selected, 1 of 3"; Show Doctor reads "Show Doctor, button. Opens the doctor view for Asha." Focus order: top bar, person button, Show Doctor, content top to bottom, tabs (approved by design-manager). Status icons are hidden from TalkBack and the word is read; the card's label is "<test> <value> <unit>, <status word>, report range <low> to <high>" (STORY-074 AC-3). Dark theme is supported (tokens). Text follows system scale to 200% in Calm; Doctor Mode caps at 1.3 (see `doctor-mode.md`).

## Decisions
- OD-004 (decided 19 Dec 2026): Doctor Mode and the app lock; see `doctor-mode.md`.
- OD-020 (decided 19 Dec 2026): record screens are marked secure (FLAG_SECURE), so recents thumbnails are blank; the visit summary is the way to share.
- App lock default (B-Q18, not an owner decision): offered at setup, on by default when the phone has a screen lock. Lock on Android only; Calm Mode on both apps (B-Q13).
- Large text (STORY-073 AC-3), team lead option B, 20 Dec 2026: tabs become top rows at font scale 1.15 or more, or when the window is narrower than 20 tu (the web rule; team lead, 20 Dec 2026: switching to rows early is harmless, a split word is not); the earlier open item (Show Doctor moving into content) is closed by it. Widths are estimates: device test at 1.0, 1.15, 1.3 and 2.0 still needed.

## Shell: large text and icons (S4-2, STORY-073 AC-3; mobile-designer, 20 Dec 2026)
Same behaviour on web (web-designer writes the web side); this section is the Android spec. Status: APPROVED by design-manager, 20 Dec 2026, with the trigger, border, row-height and chart edits made in review. Sizes below are my estimates from 20 sp text, not measured on a device.

### L1 Large-text tabs (option B, decided by the team lead)
**Why.** A bottom tab is about 120 dp wide, 112 dp after padding. "Reports" at 20 sp is roughly 75 dp at scale 1.0 and about 150 dp at 2.0 (estimate), so it cannot fit a bottom tab at large scale and would split. Rows are about 328 dp wide at 360 dp, enough for every word at 2.0.

**Trigger.** Large text is on when the system font scale is `>= calm.largeTextFrom` = **1.15**, or when the window is narrower than 20 tu, that is `width < 320 * fontScale` dp (the web's width rule, `calm.rowsWidth` = 20 tu; it also catches a narrow window from Android's "Display size" setting at scale 1.0). Below both, the bottom bar. Decided by the team lead, 20 Dec 2026, the same threshold as web (a 360 dp window at 112.5% text): switching to rows early is harmless, a split word is not. Read it with `useWindowDimensions().fontScale` (React Native's `ScaledSize` has `fontScale`; it updates when the person changes the setting while the app is open, so no restart) and put the check in one hook, `useLargeText(): boolean`, exported next to `CalmShell`. Do not use a measured label width: it flickers and is hard to test.
- **How a test forces it.** `CalmShell` takes an optional prop `largeText?: boolean` that overrides the hook. Unit test: render with `largeText` true and false and assert the rows or the bar. Hook test: mock `useWindowDimensions` to return width 360 with `fontScale` 1.0 and 1.12 (bar: 360 >= 358.4), 1.13, 1.14, 1.15 and 2 (rows; at 1.13 the width rule already gives 360 < 361.6, which is harmless), width 330 with `fontScale` 1.0 (bar: 330 >= 320), and width 300 with `fontScale` 1.0 (rows: 300 < 320). Device test: `adb shell settings put system font_scale 2.0` (reset to 1.0 after).
- The state is derived, never stored. Changing scale keeps the current tab, scroll position and person.

**Layout when large text is on.**
- No bottom tab bar. The Show Doctor button, when it arrives (slice 7), stays pinned at the bottom as in the normal shell; it is not part of this change.
- Top bar unchanged: Settings button (icon plus word, 48 dp or more) at the right.
- Directly under the top bar (and under the offline banner, if shown) the content ScrollView starts with the **tab list**: a View with `accessibilityRole="tablist"` and label `calm.tab.nav`, three rows in order Home, Reports, Trends. The list is the first thing in the scroll content, so it scrolls away with it on every tab and shows again at the top (it is not sticky: three rows at 2.0 are about 232 dp and would leave too little room).
- On every tab, the tab list is first; then the person button, then the rest of the tab content.

**Row** (one Pressable, `accessibilityRole="tab"`, `accessibilityLabel` = the word, `accessibilityState={{ selected }}`, testID `calm-tab-<name>` as today so Maestro does not change):

| Part | Spec |
|---|---|
| Size | full width, `minHeight` 72 dp (`size.target.calm` 64 is too small; use the tab height 72), grows with text; never a fixed height, never `numberOfLines` |
| Padding | `space.4` (16) left and right, `space.2` (8) top and bottom |
| Shape | `radius.lg` (16) |
| Order, left to right | icon (32 dp box, see I1 to I4), `space.4` gap, word (flex 1), `space.3` gap, selected marker (24 dp box) |
| Word | `type.calm.label` (20 sp, line 28); selected 700, others 500; left aligned; `flexShrink` 1, `flex: 1` |
| Colour, selected | background `color.primaryContainer`, word and icon `color.onPrimaryContainer`, no border |
| Colour, not selected | background transparent, word and icon `color.onSurface` (stronger than `onSurfaceVariant` because rows are the only navigation), 1 dp border `color.outline` (design-manager, 20 Dec 2026: `outlineVariant` on `surface` is 1.63:1 in light, below 3:1; `outline` is 4.61:1 light and 5.88:1 dark). Same on web |
| Selected marker | a tick drawn from a View (I5), `color.onPrimaryContainer`. Not selected: the same 24 dp box left empty so words line up. Selection is shown three ways: container fill, bold word, tick (not colour alone) |
| Press | `motion.instant` darkening (state layer 12%); no other motion; none under reduced motion |
| Between rows | `space.2` (8) |
| Around the list | top `space.2`, bottom `space.4`, side padding is the screen's `space.4` |

Height with the word at 2.0 is about 72 dp (line 56 + padding 16); the row grows only if a word wraps, which it must not (next paragraph). The three rows plus gaps are about 232 dp, so on 360 x 640 the first result is visible only after the list. Accepted by design-manager, 20 Dec 2026: the list is not pinned and scrolls away, so it costs one scroll, not screen space; the tab's title and the tick on the current row show where the person is.

**No word is ever split.** Each tab word is one word and a row is 328 dp wide, more than 2x the widest word at 2.0 (estimate). The word Text uses default breaking, no `numberOfLines`, no `ellipsizeMode`, and the row has no fixed width. A hard requirement for the react developer: set `android_hyphenationFrequency="none"` (React Native's Text prop) so Android never hyphenates a word, and never set `adjustsFontSizeToFit`. Hindi words (v1.1) follow the same rule; the row grows downward instead. Test: with `largeText` on at scale 2 on a 360 dp phone, `onTextLayout` for each word reports one line (`lines.length === 1`); fail the test if not.

**States.** Empty, loading, error, offline, locked and no permission are the tab content's states and are unchanged; the tab list is shown in all of them (loading and error too, so a person can leave a failed tab). Locked: not drawn (CM-6 covers the whole screen). Offline: banner under the top bar, tab list under the banner.

**Accessibility.** Focus order: top bar Settings button first, then the tab list (Home, Reports, Trends), then the person button, then content, then (slice 7) Show Doctor. TalkBack reads "Home, tab, selected, 1 of 3" and "Reports, tab, not selected, 2 of 3"; the icon and tick are hidden from TalkBack (`importantForAccessibility="no"`, `accessibilityElementsHidden`). Row touch target is the whole row, 72 dp high, at least 48 dp as required. When the tab changes, focus stays on the pressed row and the change is announced as "selected"; focus is not moved into the content. Keep the normal-scale order too: top bar, person button, Show Doctor, content, tabs.

### Icons (all Calm Mode; both bars and rows)
**Rule.** Same four pictures as web: house (Home), document (Reports), chart (Trends), gear (Settings). Drawn with plain `View`s, no library and no font glyph, in a 32 dp box (`alignItems`/`justifyContent` centre, `overflow: 'visible'`), stroke 3 dp, `radius.xs` (4) on corners, one colour (the row or tab text colour, so contrast is that of the word, AA). Hidden from TalkBack; the word is the label. No text inside any icon. All coordinates below are in dp inside the 32 box, measured from the top left; rotation uses `transform: [{ rotate: '45deg' }]`.

| ID | Icon | Pieces |
|---|---|---|
| I1 | House | Roof: View 16 x 16, `borderTopWidth` 3, `borderLeftWidth` 3, rotated 45 deg, left 8, top 5 (an upward point). Walls: View 22 x 14, `borderWidth` 3 on left, right and bottom, no top, `borderBottomLeftRadius` and `borderBottomRightRadius` 4, left 5, top 15. Door: filled View 6 x 9, left 13, top 20 (all fills in icon colour) |
| I2 | Document | Page: View 22 x 28, `borderWidth` 3, `radius.xs`, left 5, top 2. Three text lines inside, filled Views 12 x 3, 12 x 3 and 7 x 3 (radius 1.5) at left 10, tops 9, 15 and 21 |
| I3 | Chart (bars; web uses the same picture, Material `bar_chart`, design-manager 20 Dec 2026) | Axis: View 28 x 26, `borderLeftWidth` 3 and `borderBottomWidth` 3, left 2, top 2. Three filled bars, each 5 wide, bottom-aligned 4 dp above the axis: heights 9, 15 and 21, left 9, 16 and 23 (radius 1) |
| I4 | Gear (Settings) | Ring: View 18 x 18, `borderWidth` 4, `borderRadius` 9, centred. Teeth: four wrapper Views 32 x 32, absolutely placed, rotated 0, 45, 90 and 135 deg; each holds two filled Views 5 x 7 (radius 1), one touching the top edge and one the bottom edge, horizontally centred. That gives eight teeth round the ring |
| I5 | Selected tick | In a 24 box: View 10 x 18, `borderRightWidth` 3 and `borderBottomWidth` 3, rotated 45 deg, left 7, top 1 |

Put them in one file, `CalmIcons.tsx` (`CalmIcon name="home|reports|trends|settings|look|tick" color size`), and delete the shape code now in `CalmShell.tsx`. Sizes scale with `size` (default 32) by multiplying every number above, so Doctor Mode (40) can reuse them; do not scale with font scale (icons stay 32 dp at large text; the row grows through the word).
Each icon has a test id `calm-icon-<name>`; a snapshot test of the View tree is enough (no pixels). The design-manager or a device check should compare them to web's at 32 dp: same four shapes, same stroke weight.

**Library, if the Views look wrong on a device.** Not needed and not added. If one is ever wanted, the nearest candidate is the Material Icons font that Expo ships as part of `@expo/vector-icons` (comes with the `expo` package; `package.json` does not list it by name). I did not verify its licence, that it works in an offline-only build, or the current version; someone must check the licence (my recollection is Apache 2.0 for Material Icons, unverified), that it is free, and compatible with Expo 58, before it is used. An SVG library (for example `react-native-svg`) is a second option, same checks. Neither is part of this slice.

### Settings "How the app looks" icon (replaces "◐", `common.iconLook`)
I could not verify that U+25D0 renders in Android's default fonts: it is in the Geometric Shapes block, and Roboto is not known to include it, so on some phones it may show as an empty box or come from a fallback font with a different size. The same doubt applies to the other text glyphs in `common.json`: `iconBack` "←", `iconError` "!" (plain letter, fine), `iconTick` "✓" and `iconInfo` "ℹ". Decision: replace "◐" now with a View-drawn shape; the react developer or QA should check the others on a device, or draw them too (a design-manager call, out of scope here).
- **Look icon (name `look`).** A 24 dp circle: outer View 24 x 24, `borderWidth` 3, `borderRadius` 12, `overflow: 'hidden'`, with one filled child View 9 wide and full height on the left (the left half, as the glyph). Colour `color.primary` as the row text now is. Hidden from TalkBack (the row label already reads "How the app looks, Calm").
- In `SettingsScreen.tsx` replace `<Text>{t('common.iconLook')}</Text>` with `<CalmIcon name="look" size={24} />` (no Calm/Standard difference), keep the 8 dp gap. Remove the key `common.iconLook` from `common.json` and from any other locale file and from the i18n key check.
- Because the icon is a picture and not a string, no i18n rule applies to it.

- Device test, not a decision: Calm chrome at 200% font (see Shell).

## Interim (slice 5-6) (added 20 Dec 2026; S5-0b, S5-B4, S5-B8, S6-B1)

### Home slots and what shows (S5-0b, S5-B8)
Home is built as fixed slots; each renders nothing until its PR (NAVIGATION 11.1). Final order, top to bottom:
1. Update banner slot (STORY-089), above the person button, dismissible; Calm: 64 dp "Download" button.
2. Person button.
3. Show Doctor (S6-B1).
4. Emergency card button (S5-B3).
5. Values to check card (S5-A11), only while a value waits (above the results, OD-046).
6. Out of range and Latest results (S5-B8) or the waiting panel (NAVIGATION 11.4).
7. Unfinished scan card slot (S6-A2): "Unfinished scan: 3 pages", "Continue", "Discard".
8. Standard: Add a report. Calm: Add a report outlined, 64 dp. "Visit summary" and "Medicines" are not shown before slice 7.
9. Footer (NAVIGATION 11.3).
The five Home slots of S5-0b are 4 to 8 above plus the update banner; the unfinished-scan card has its own slot so S6-A2 does not edit `HomeScreen.tsx`.

Home in S5-B8: "Out of range" shows every out-of-range key test as a card, but at most 5 at once; a 56 dp button "Show all 9 out of range" expands the rest in place (no new level). "Latest results" shows the key tests that have a value, at most 6 at once, with "Show all 14" in place. The numbers 5 and 6 are design limits for one screen of calm reading, not clinical; the key-test list itself comes from the clinical-data-specialist (A-Q14). Until the list is accepted, S5-B8 does not build region 6's "Latest results" cards from a guessed list; it shows only "Out of range" and the waiting or empty states. "Up 12 since 14 Jun 2026" and "First result" are the only change words. No interpretation words anywhere.

### CM-4 Whose reports? (S5-B4), complete
Screens it opens from: Home, Reports and Trends (the person button), and Show Doctor never opens it.
- **"Everyone"**: appears as the first row, above the people, **only when CM-4 is opened from Reports** (DF-1; the filter sheet also has "Person"). Row: icon groups, "Everyone", line "Reports of all of you, newest first". On Home, Trends, Doctor Mode, the emergency card and the Add a report flow there is no "Everyone": those screens always show one person.
- Two stored choices, both **stored on the account** (team-lead ruling, 20 Dec 2026, the same on Android and the web; the stored thing is a person id, not health data), so they follow the person to every device: the person for Home, Trends and Show Doctor (not the emergency card, which always opens EC-1 or the user's only card: S5-B3 decision Q1, 21 Dec 2026); and, for Reports only, a person or Everyone. Any single-person pick, from Home, Reports or Trends, sets both choices; picking Everyone on Reports does not change the person on the other tabs. The emergency card never waits for the stored choice or the people list: it opens offline from the saved copies (`emergency-card.md`). Exact ids, states and the load-failed state: `docs/design/contracts/S5-B4.md`.
- When Reports shows "Everyone": the button reads "Showing: Everyone"; each row names its person (DF-1 existing). Show Doctor on that tab (Calm) reads "Show Doctor for Asha" (the person of the other tabs), so it can never open for an unclear person. Add a report on that tab opens UP-2 (choose a person) as usual.
- Rows 72 dp, own person first with "(you)", names with initials in a circle; at most 15 people so no search field.
- The sheet lists everyone the user can see. The rule that it is hidden with one person stays (the person button is then not shown, and Reports needs no "Everyone").
States:
| State | Behaviour |
|---|---|
| Loading | The sheet opens at once with the people already known from Home; if the list is still loading, "Loading people..." |
| Error | "We could not load the people. Try again." with "Try again"; the current person stays chosen |
| Offline | Interim (NAVIGATION 11.2): the current person stays selectable; every other row is disabled with "Needs a connection" because choosing them would load their data. "Everyone" the same |
| Locked | CM-6 first; the sheet is not restored |
| No permission | None: every role can choose any person to look at |
| Choice cannot be saved | The screen switches anyway for this session; line under the person button "We could not remember your choice." (one string with the web, `w.person.notSaved` becomes shared) |
| Chosen person no longer available (hidden, withdrawn, removed) | The app falls back to the user's own person and shows one snackbar "Asha is not available any more. Showing you." (the same words whatever the reason, so nothing about why is revealed). The fallback is the signed-in person on every tab, Reports included (a stored Everyone is not "gone" and stays). A family that shrinks to one person drops the choice silently. |
Storage: decided, on the account for both platforms (team-lead ruling, 20 Dec 2026).

### Calm chrome at 200% font (open item for S6-B1)
Needs a device screenshot and the design-manager's ruling before S6-B1 builds. NOT TESTED. What the build must provide for the ruling: screenshots of Home, Reports and Trends at 360 x 640 dp and at 360 x 800 dp, system font 200%, display size default and large, with the pinned Show Doctor and the tab bar, measured chrome height and the content height left. Proposal for the ruling (not in force): if chrome (top bar + pinned button + tab bar) is more than 40 percent of the window height, the tab bar keeps its words and the pinned Show Doctor becomes a 72 dp row at the start of the scrolling content on all three tabs, followed in focus order by the content. The button is then not visible without scrolling at 200%, which the "always visible" rule (NAVIGATION section 5) does not allow, so this is the design-manager's call. The alternative is to keep it pinned and cut the chrome elsewhere (for example a one-line top bar). The tab labels are already one word each, so wrapping is not the problem; the heights are.

### Show Doctor and other Home items offline (interim)
NAVIGATION 11.2 rules apply. "Show Doctor" opens from a memory-only copy when one is ready, otherwise it needs a connection (see `doctor-mode.md`, Interim). With no phone screen lock it is replaced by the row "Show Doctor needs a screen lock". The person sheet, trends and reports show "Needs a connection" and "Try again" when a load is needed.
