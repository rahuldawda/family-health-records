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
Behaviour: saved on the account and applied at once; no restart; works offline and syncs later (STORY-072). Switching back restores the previous layout. From Settings the same screen opens with the current choice selected and button "Save". Keys `m.calm.look.*`.
The owner cannot force a look on others (STORY-072 permissions).

### CM-2 Lock the app? (setup step; B-Q18 pending)
Body "Ask for your fingerprint, face or phone PIN when you open the app after 5 minutes away." Main "Turn on lock" (system biometric prompt confirms); secondary "Not now". Recommendation (pending B-Q18): on by default when the phone has a screen lock; if the phone has no screen lock: "Your phone needs a screen lock first" with "Open phone settings" (STORY-078 AC-6) and "Not now". Turning lock off later in Settings asks the person to unlock first (STORY-078 AC-7).

### CM-3 Home (both modes; main region differences below)
Top bar: title "Home", Settings icon button (Calm) or nothing extra (Standard, where Settings is under More). Region order:
1. Person button "Showing: Asha (you)" (56 dp; opens CM-4). Hidden when the family has one person.
2. Show Doctor button (standard: inline, 72 dp; Calm: pinned above the tab bar, see shell).
3. "Out of range" section first (STORY-028): cards, each: test name (`type.calm.title`), value (`type.calm.value`, 44 sp), unit, then the status triple (icon 32 dp + colour + word, e.g. arrow_upward "High"), then "Report range 150 to 199 mg/dL", date. Tap opens the trend (TR-2). Under it the "See on report" text button (min 48 dp).
4. "Latest results" (key values, same card, "In range" with check_circle). Calm shows only sections 3 and 4.
5. "Values to check" card, "<n> values to check" with main-style outlined button "Check them" (VR-1). Only for people who may confirm (STORY-013 edge): hidden for Viewers and for Members on other people. Calm: shown only when the user is on a person they may confirm.
6. "Emergency card" button (outlined, 64 dp, icon emergency): EC-1/EC-2.
7. Standard only: "Visit summary" row, "Medicines" card, extended button "Add a report". Calm: "Add a report" appears as an outlined 64 dp button at the bottom when the role permits (STORY-073 permissions), "Print visit summary" as a text link at the very end (level 2).
8. Disclaimer footer (`disclaimer.footer`).
Change since last test uses words: "Up 12 since 14 Jun 2026" with an arrow icon, never "better" or "worse" (STORY-028 AC-2). First value: "First result".
Keys `m.calm.home.*`.

### Shell (Calm Mode)
Bottom: Show Doctor button (72 dp, full width, filled, icon stethoscope, text "Show Doctor", `type.calm.label`), then tab bar (72 dp tall, three tabs Home, Reports, Trends, icon 32 dp plus `type.calm.label` under it; selected tab: `color.primaryContainer` pill and the TalkBack state "selected"). No drawer, no fourth tab, no floating buttons. At 200% font the tab labels may wrap to two lines; height grows, text is never truncated (STORY-073 AC-3). Fixed chrome total at 360 x 640 dp: top bar 56 + Show Doctor 72 + tabs 72 = 200 dp; content scrolls in the remaining space. At 200% font and 360 x 640 the chrome may reach about 300 dp: if so the Show Doctor button moves into the top of the Home content on Reports and Trends only and the tab bar stays; design-manager to approve (open item, to test on a device).

### CM-4 Whose reports? (sheet)
List of people, own person first marked "(you)", each row 72 dp with name and age. Calm shows photo-less initials in a circle plus the full name (initials image has no text baked in: the initials are real text). Picking sets the person for all three tabs and for Show Doctor. Offline: other people show "Available when online" and are disabled with that reason.

### CM-5 Settings (level 2 in Calm; More tab in Standard shows these rows plus Family, Activity, Trash)
Plain list, 72 dp rows, each icon + words: "How the app looks" (CM-1), "Lock the app" (switch with words On/Off), "Your privacy" (CN-5), "Download my data" (CN-6), "Leave the family" (FS-9), "Delete my account" (CN-7), "About and disclaimer" (CN-4 text), "Sign out". Calm Settings does not list Family or Activity (STORY-068). Calm Settings has a row "Trash" (icon delete), because STORY-081 puts Trash in settings and not in the three tabs; its placement spec is SC-1 in `secondary-screens.md`.
Sign out: no "are you sure": it signs out at once and wipes the local copy; the sign-in screen then explains "You signed out. Your saved copy was removed from this phone." Because sign-out loses the offline copy, the row has a sub-line "Removes the saved copy from this phone".

### CM-6 Locked
Full screen on `color.surface`, nothing from the app drawn behind it, window marked secure. Title "Locked", one line "Use your fingerprint, face or phone PIN.", main button "Unlock" (follows the chosen look: 64 dp in Calm, 56 dp in Standard; before a look exists, which is the case today, Standard 56 dp and `type.*` sizes; opens the system prompt allowing device credential). Cancelling stays on this screen. No other control and no health text. Cold start with lock on shows this first (STORY-078 AC-2). Triggers: returning after 5 minutes in the background. Doctor Mode never shows it while open; leaving Doctor Mode asks for this unlock and Doctor Mode closes here after 10 minutes untouched (OD-004, decided 19 Dec 2026).

## Shell banners (both modes)
- Offline banner: below the top bar, `color.primaryContainer`, icon cloud_off, words "Offline. Showing what is saved on this phone." Never icon only.
- Update banner (STORY-089): at the top of Home, "Update available: version 1.4.0" with button "Download" (opens the release page in the browser, system asks to allow install); "Not now" dismisses until a newer version. Calm: the button is 64 dp.
- Removed or signed out: SI-5 and SI-6.

## States (all six; Home and shell)

| State | Behaviour |
|---|---|
| Empty | Home with no values: "No results yet" and, for people who may add, the "Add a report" button. Reports tab empty: "No reports yet" (Viewers: "Ask your family to add one"). Offline with nothing saved: "Nothing saved on this phone yet" |
| Loading | Section placeholders with the words "Loading..."; the Show Doctor button and tabs are usable immediately. Cached data is drawn first, then updated |
| Error | One large "Try again" button in the failed section; other sections keep working. Message `common.loadFailed` |
| Offline | Banner as above. Own person from cache. Other people: "Available when online" in the person sheet and on their cards. Show Doctor for own person works; for another person "Needs a connection" (STORY-029 AC-7) |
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
- Device test, not a decision: Calm chrome at 200% font (see Shell).
