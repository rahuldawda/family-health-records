# Flow: Doctor Mode (hand the phone to the doctor)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md` section 6. Tokens: `docs/design/tokens.md` (`type.doctor.*`, section 8: "no navigation chrome except a Back to my app button; nothing editable"). Key prefix `m.doctor.*`.

Purpose: a doctor with about 30 seconds sees one person's out-of-range values first, then key values, and can open a trend or the source page, without help, without logging in, and without being able to change anything.

Stories: STORY-029 (one tap, one person, no lock), STORY-030 (content, read-only), STORY-028 (summary), STORY-026/027 (trends), STORY-015 (source page), STORY-084 (source deleted), STORY-090 (disclaimer), STORY-074 (status), STORY-078 AC-8 (lock while in Doctor Mode).

## Screens

| ID | Title | One main action |
|---|---|---|
| DM-1 | Doctor Mode: Latest results | open a value (the cards are the actions); no filled button |
| DM-2 | Doctor Mode: trend (title = test name) | Back |
| DM-3 | Doctor Mode: Report page | Back |

Every screen is at most 2 taps from DM-1; Back returns in one tap (STORY-030 AC-4). The doctor never sees a person switcher, a menu, a search, a filter, a settings link, or any control to add, edit, delete, confirm, review, share or print (STORY-030 AC-2, AC-3 on web).

### Entry
From "Show Doctor" (both platforms; Calm on every tab, Standard on Home and the person page). The screen it opens is titled "Doctor Mode". One tap, for the person currently shown; no choice, no confirmation. The first screen after the tap is DM-1 for that person. If the phone has no saved copy of that person and is offline: the tap shows "Needs a connection" and stays where it was (STORY-029 AC-7).

### DM-1 Latest results (first screen; must fit a 360 x 640 dp phone)
Regions, top to bottom, on `color.surface`, text scale capped at 1.3x of the system setting (tokens Q5, pending), `type.doctor.*` regardless of a smaller system font:
1. Top row: "Back to my app" (icon arrow_back plus words, `type.doctor.label`, 56 dp, top left). Nothing at the right.
2. Header: person's name (`type.doctor.headline`, 40 sp) and age ("Age 71") on one line group, plus "Latest results" (`type.doctor.title`, 32 sp). The name makes it plain whose record this is.
3. Section "Out of range" (`type.doctor.title`): the first value is visible without scrolling (STORY-030 AC-1). Each value is a card (`color.surfaceContainer`, `radius.md`, 96 dp or more): test name (`type.doctor.body`, 28 sp), the value (`type.doctor.value`, 56 sp, tabular figures) and unit, then the status triple (icon 40 dp + colour + word "High" or "Low" in `type.doctor.label`), then "Report range 150 to 199 mg/dL" and the date "14 Jun 2026", then the change line "Up 12 since 14 Jun 2026" with an arrow icon (never better/worse). Chips "Unverified" and "Source deleted" appear on the card where they apply. The whole card is one target: tap opens DM-2 for that test.
4. Section "Other key results": the key tests (list pending Q14, clinical-data-specialist) as the same cards with "In range" (check_circle) or "No range on report" (icon `remove`, `status.noRange` colours, word always shown; a dash is never drawn as a tick).
5. If a person has no out-of-range values: the section says "None out of range" and key results follow.
6. Link row "Emergency card" (read-only, opens EC-2 in the same Doctor style).
7. Footer: `disclaimer.footer` the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`) in `type.doctor.label`; it never covers a value (it scrolls at the end; the first screen shows it if space allows, else one scroll).
One-line explanation shown the first time "Unverified" appears on the screen: "Unverified: read by the app, not yet checked by a person." (pending a check with a doctor, tokens Q4). Pending values (waiting for review) are never shown. Unverified values are shown with the chip. Doctor Mode never shows the review list.
Keys `m.doctor.latest.title|outOfRange|other|none|emergency`.

### DM-2 Trend (one tap from DM-1)
Header "Cholesterol 2014-2026" style: test name plus first and last year (STORY-030 AC-7), back button as above. The same chart as `trends.md` TR-2 with Doctor sizes: axis and labels at least 24 sp, markers 20 dp with the shapes of tokens section 4.2, 3 dp lines with patterns, direct labels, the report band with its limit labels, values at the point on tap. The chart scrolls horizontally with "Earlier" and "Later" buttons (56 dp). A tap on a point opens a panel inside the screen (no new level) with date, value, unit, status triple, range, "Unverified" or "Source deleted" chips and the button "See on report" (opens DM-3). Preset multi-test charts (for example Cholesterol with total, HDL and LDL) open here read-only; no "Add a test" and no legend controls other than reading (the legend is text). "Show as list" is available (read-only table) for accessibility.
Key `m.doctor.trend.*`.

### DM-3 Report page (two taps from DM-1)
The saved page image full width with the source row highlighted by a frame plus the label "Row for LDL cholesterol"; buttons "Bigger", "Smaller" (zoom has a button alternative to pinch), "Previous page" and "Next page" of the same report; "Back" returns to the trend in one tap. Download or cache missing: "We could not open this page. Needs a connection" with Back. Source deleted: no link exists.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | DM-1: name and age, then the truthful empty state of "Interim (slice 5-6)" below (never "No results recorded" while reports exist); emergency card row still shown; disclaimer footer. DM-2 not reachable |
| Loading | DM-1 shows the header at once and "Loading results..." in large type (static); saved copy first so it is usually instant |
| Error | One message in large type "We could not load this person's results." and one big "Try again"; "Back to my app" stays |
| Offline | Slices 5 and 6: the memory-only copy rules of "Interim (slice 5-6)" below (never "saved on this phone"). From slice 7 (saved copy): own person opens from the saved copy with the offline banner in large type ("Offline. Showing what is saved on this phone."); another person: the entry says "Needs a connection" and does not open; a doctor opening a page not saved sees "Needs a connection" |
| Locked | Doctor Mode opens only from an unlocked app. While it is shown nothing is editable and no lock screen interrupts reading. Leaving Doctor Mode ("Back to my app") requires the app lock (fingerprint, face or phone PIN); the doctor is never asked for it, only the person taking the phone back. After 10 minutes without a touch Doctor Mode closes to the lock screen CM-6 (10 minutes is a proposal to tune; reason: a phone handed over may be left behind). With the app lock off, leaving still asks for the phone's screen lock (O4 = A; see Interim). OD-004, decided 19 Dec 2026 |
| No permission | Every role (Viewer too) may open Doctor Mode for any person in the family; the screen has no editable control for anyone, the Owner included. Nothing is hidden or greyed because nothing is editable |

## Calm Mode variant
Doctor Mode is the same whether or not Calm Mode is on (STORY-030 edge). Calm users reach it from the pinned "Show Doctor" button (72 dp) on all three tabs.

## Exit (OD-004, decided 19 Dec 2026)
"Back to my app" asks for the app lock (fingerprint, face or phone PIN) before it leaves Doctor Mode; Doctor Mode also closes to the lock screen after 10 minutes without a touch. Opening Doctor Mode needs no extra step. With the app lock off the button still asks for the phone's screen lock (O4 = A, team lead, 20 Dec 2026). Considered and not chosen: leaving without unlock. Web: no app lock; Back returns to the app and an idle tab signs out after 10 minutes. Opening Doctor Mode for a person is one "view" entry in Activity.

## System Back, gestures and recents (Android)
- System Back button and Back gesture (including edge swipe): on DM-2 and DM-3 they act exactly like the on-screen "Back" (one level up). On DM-1 they act exactly like "Back to my app", i.e. the same app-lock exit; they never drop the doctor into the family's app without it (DISCOVERY_SUMMARY D4 recommendation; if the owner chooses "no PIN to leave", all of these simply return).
- Switching to the recents list or the Home screen counts as leaving: Doctor Mode is not kept open behind the lock. When the app is opened again it shows the lock screen CM-6 first (the same rule as the 5-minute background lock, but with no wait for Doctor Mode); with the app lock off nothing changes.
- The 10-minute no-touch close also goes to CM-6.

## Accessibility
Text targets at least 56 dp; all controls labelled; reading order = visual order: back, name, age, section heading, cards. Each card's TalkBack label: "<test> <value> <unit>, <status word>, report range <low> to <high>, <date>, unverified" (STORY-074 AC-3). Status icons hidden from TalkBack. The 1.3x cap keeps content on screen; at the cap a card stays one line group with no clipping; if the system setting is above 1.3x a notice is not shown (the cap is silent). Contrast per tokens; the chart keeps shape cues in black-and-white. Landscape: header and the first card side by side, no overlap (STORY-030 edge). No motion beyond screen cut (`motion.screen` 300 ms or none under reduced motion).

## Decisions
- OD-004 (decided 19 Dec 2026): Exit, lock and the 10-minute close as above. Also applies to system Back, the Back gesture, and recents or Home.
- Emergency card row on DM-1: included (read-only, one tap away); a design choice approved by design-manager, not an owner decision.
- Tokens Q4 and Q5 (arm's-length test with a real doctor; 1.3x font cap) and A-Q14 (the list of key tests, from clinical-data-specialist) remain open and are not owner decisions in D1 to D21.

## Interim (slice 5-6) (added 20 Dec 2026; S6-B1, S6-B2)

Decided by the team lead, 20 Dec 2026 (security review): leaving Doctor Mode always asks for the phone's screen lock (O4 = A), even with the app lock off. On a phone with no screen lock "Show Doctor" is not shown. Nobody can enter Doctor Mode without a way out. This replaces the older sentences about leaving without unlock.

### DM-1 truthful empty states (O1: nothing is auto-accepted)
Only checked values are shown (plus any Unverified one, with its chip). "No results recorded" is never written while reports exist.
1. Reports exist, no value checked yet: name and age, then `type.doctor.headline` "No checked results yet", then `type.doctor.body` "<n> reports are saved for <Asha>. Their values have not been checked by a person yet." The emergency card row and footer follow.
2. Some checked, some waiting: cards show checked values only; after the cards, "<n> more values have not been checked yet and are not shown."
3. No reports at all: "No reports saved yet."
4. Reports saved but no values read (photos, handwritten): "<n> reports are saved. The app has not read any values from them."
5. Out of range first (newest date, then test group, then name; no ranking by how far). At 1.3x on 360 x 640 dp: above a scale of 1.15 on a window under 700 dp the title "Latest results" is not drawn as a line (it stays as the accessibility title) and the age sits on the name's line; test name, value, unit and status word of the first card must be above the fold. Device screenshots at 1.0, 1.3 and 2.0 (capped) go in the PR. NOT RUN here.
6. "Other key results" until the key list (A-Q14) is accepted: checked values not out of range, newest first, up to 8.
7. Footer per NAVIGATION 11.3 (`type.doctor.label`).

### Memory-only copy (team-lead ruling, pending security-engineer sign-off) and the connection states
Before slice 7 nothing is saved on the phone. While Home or the person page is loaded online, a screen lock is set and a person is shown, the app prepares DM-1's data for that person in memory only. It is dropped on lock, sign-out, person change and app close, and never written to storage.
| Situation | What is shown |
|---|---|
| Tap "Show Doctor", copy ready (online or offline) | DM-1 opens at once. Offline: a large banner "Offline. Showing what was loaded when you opened the app." (never "saved on this phone") |
| Tap, no copy, online | DM-1 loads with "Loading results..." (static) |
| Tap, no copy, offline | Stays where it was; one line under the button: "Show Doctor needs a connection right now. Connect, then tap again." Nothing opens |
| Copy dropped (app closed or locked), offline | Same line |
| Inside DM-1, connection drops | DM-1 stays. DM-2 and DM-3 not yet loaded show "Needs a connection" with "Back" |
The copy's age shows under the banner: "Loaded 14:05" (`type.doctor.label`). This replaces "needs a connection until slice 7" in `calm-mode.md`.

### No screen lock: "Show Doctor" is not shown
Checked each time Home or a tab is drawn and when the app returns to the front. With no screen lock the button is not drawn; in its place, same spot and height (Calm pinned 72 dp, Standard inline), a row "Show Doctor needs a screen lock" (icon lock, words, chevron, outlined). Tapping it opens a sheet:
- Title "Show Doctor needs your phone's screen lock".
- Body "So your family's records stay private when you hand over the phone, the app asks for your phone's lock before it leaves Doctor Mode. This phone has no lock yet."
- Main "Open phone settings" (the security settings; if the platform cannot open that page, the main settings; if neither, the button is not shown and the body adds "Open Settings on your phone and look for Security or Screen lock."). Outlined "Close". 56 dp (Calm 64).
- Returning with a lock set closes the sheet and brings back the normal "Show Doctor" button, no restart.
TalkBack: "Show Doctor needs a screen lock, button. Opens an explanation." The API for "a screen lock is set" is the android-developer's to name (UNVERIFIED here). If the lock is removed while Doctor Mode is open (only possible by leaving the app, which ends Doctor Mode) "Back to my app" returns at once.

### Exit (S6-B2): O4-A copy
"Back to my app", system Back on DM-1, the Back gesture and the edge swipe open the phone's own prompt, app lock on or off. Prompt title "Leave Doctor Mode", line "Use your phone's lock." (fingerprint, face, PIN, pattern or password). The doctor is never asked. Cancel or wrong: Doctor Mode stays as it was, no message. System error (not a cancel): a large line at the top of DM-1 "We could not ask for your phone's lock. Try again." and the button stays; the app never leaves without the check. Success: back to where the person came from. DM-2 and DM-3: Back goes up one level, no prompt.
Idle: after 10 minutes untouched Doctor Mode closes to CM-6 even with the app lock off; unlocking returns to Home. Web: an idle tab signs out after 10 minutes and SI-5 uses the web's `w.doctor.idleClosed` text (web-designer's file).
