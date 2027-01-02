# Navigation, screen names and glossary (mobile and web)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
The web-designer follows the names, tab order, icon names and glossary in this file verbatim. A change
is proposed to the mobile-designer, not forked. Tokens: `docs/design/tokens.md`. Flow specs: `docs/design/mobile/<flow>.md`.

Icon names are Material Symbols names from my own knowledge; I did not open the icon catalogue.
UNVERIFIED: react-developer / android-developer confirm each name exists at build time
(https://fonts.google.com/icons). Every icon shown in the app has a visible word beside it or under it.

> **Gone from the screen since STORY-122 (1 January 2027), wherever a page of this folder still names it:** the second sentence "Connect to the internet, then try again."; "You can stop at any time. Your place is kept."; "Still waiting" under "2 skipped"; "12 of 25 values checked." and the number of values after "Next:"; the hint "Type what is printed on your paper." (the field is "Value on the paper"); "Reports of all of you, newest first" under "Everyone"; the chip "Has a sign-in" (only "No phone" is marked); the help line under "Their Google email"; "If your computer cannot make calls, use the number above." (the number itself is the link); "Add one medicine at a time."; the drop area of "Add a report" (a file can be dropped anywhere on the page); the number of pages beside the list of pages; the title "Point details" (it is the date). A form asks for what is missing only after its button is pressed, at the first missing field. The person button shows the name alone and is spoken "Showing: <name>". Bigger, smaller, earlier, later, previous and next are signs with spoken names; in Calm they keep their words.

## 1. Rules for the whole app

1. Three levels deep at most in Calm Mode: level 1 = a tab; level 2 = a screen opened from a tab; level 3 = one screen opened from level 2. Sheets, dialogs and snackbars are not levels. Doctor Mode is a separate mode (section 5), at most 2 taps from its first screen.
2. One main action per screen: one filled button (`color.primary`). Everything else is outlined or a text button.
3. Undo instead of "are you sure?": an 8-second snackbar with "Undo" (tokens section 10). A confirm step exists only for: delete my account, owner approving a leave or removing a member (data moves for good). Correcting a value asks for a reason first (OD-037, 23 Dec 2026): that one step says what changes and does it, and no "are you sure?" follows. A correction has no "Undo": the person corrects again (`contracts/CORRECTIONS.md`). From v1.1 (OD-039) moving a value or a report to Trash asks for a reason in the same way, with "Undo" for people who may restore it; that replaces the separate "Move to Trash?" dialog of OD-011.
4. Status = icon + colour + word, beside the report's own range (tokens section 3). Unverified values are visibly distinct (hollow marker, word "Unverified"). Source-deleted values carry the words "Source deleted".
5. Every value links to its source page ("See on report"), except when the source is deleted.
6. No text in images. Every string goes through i18n; keys are suggested in each flow spec as `m.<flow>.<screen>.<element>`; shared strings are in section 8. Key mapping rule (N5): the spec names `m.<flow>.<screen>.<element>` (and `w.` for web-only) are working names. In code there is one shared catalogue in `packages/i18n/locales/en/*.json` with keys `<flow>.<...>` and no `m.`/`w.` prefix (for example `signin.*`, `family.*`, `consent.*`). Strip the prefix. Mobile and web share a key when the words are the same; a string whose words differ on one platform gets its own key (for example mobile `signin.again.body` and `signin.again.wiped`, not web `signin.status.again`).
7. Disclaimer footer (catalogue key `disclaimer.footer`, text in `packages/i18n/locales/en/disclaimer.json`) sits on every screen that shows lab values, and on the visit summary, emergency card and Doctor Mode (STORY-090; placement from `CONSENT.md` C6). Key `disclaimer.footer`.
8. No advice and no interpretation text anywhere ("better", "worse", "improving", "normal for your age" never appear).
9. Touch targets at least 48 dp (Calm 64 dp for primary buttons, tabs 72 dp), at least 8 dp apart. Screens shown before a look is chosen use Standard sizes (`size.targetMain`); Calm sizes apply only after Calm is chosen (owner, 20 Dec 2026, option B).
10. The web app uses the same names. Differences: web has no camera scan, no app lock, no offline mode (OD-007, decided 19 Dec 2026: the web caches nothing), top navigation instead of a bottom bar above 768 px, and the entry button is "Show Doctor" on both platforms (REQ-027); "Doctor Mode" is the name of the screen it opens on both. STORY-029 AC-2 wording must change to match (requirements-analyst).
11. Nothing moves under a finger (design-manager, 23 Dec 2026). Nothing that arrives after loading may stand above something that can be pressed, unless its room is kept from the first draw. On Home, web and Android, both looks:
    - Update banner (Android; none on the web): it has no kept room. It is drawn only if the offer was known before Home was drawn. Found later, it waits until Home is opened again or the app returns to the front.
    - Person button: its room is kept from the first draw and stays empty with one person. The "not saved" line, the "person no longer available" message and the "could not load" box for people stand below the Emergency card button, before the results, never above it.
    - Results (everything in the flow after the Emergency card button: "Values to check", the summary or the waiting panel, and "Add a report" where it does not float, which is the web in both looks and Calm on Android) are drawn once, together, when the summary, the count and "who may add" have each answered or failed (each read has its time limit). Until then there is one line, "Loading results...", and nothing to press below it. A part that failed shows its own error in its own place; the others show as usual. The web drop area comes with the button. Standard on Android keeps the floating button, which does not wait.
    - A later read behind a drawn Home changes the results only while no finger or mouse button is down.


## 2. Glossary (one word per thing, used everywhere)

| Use this | Not this | Meaning and where |
|---|---|---|
| person | profile | A human whose records are kept. "Showing: Asha". The word "profile" never appears in the UI. Code and database keep `profile`. |
| family | group | The invite-only set of people who share the app. "Your family". Never "group" in the UI. |
| report | document, file, paper, record | One saved item: a lab report, prescription, bill, scan and so on. Tab name "Reports". Its kind is the "type" (chip). Exception: the compliance consent copy says "papers" (see decision D1). |
| type | document type, category | Lab report, Prescription, Scan or imaging report, Discharge summary, Consultation note, Vaccination, Bill, Insurance policy, Other. |
| test | marker, biomarker, analyte | One measured thing, e.g. "LDL cholesterol". Filter label "Test". |
| value | result, reading | One number read from a report (e.g. 142 mg/dL). "Values to check" is the review queue name (as in STORY-013 and STORY-014). |
| range | normal range, reference | Always "report range" or "Range on report": the range printed on that report, never ours. |
| High, Low, In range, No range on report | abnormal, critical, normal | The four status words (`status.high`, `status.low`, `status.inRange`, `status.noRange`). |
| Unverified | unconfirmed, auto | A value no person has confirmed yet (`status.unverified`). |
| Source deleted | orphaned | The report was deleted but the confirmed value stays (`status.sourceDeleted`). |
| See on report | open source, view original | Opens the report page where the value was read. |
| Add a report | upload, import | The verb for putting a report in. Technical words "upload" and "import" are not used on screen, except "Import many" for bulk (see `upload-and-share.md`). |
| Trash | bin, recycle, deleted items | v1.1. Deleted reports and values wait 30 days. "Move report to Trash", "Move value to Trash". A report: "Deleted permanently in N days" (its file is erased). A value: "Can be restored for N more days" (the old number stays under Changes). Bringing back is always "Restore". |
| Corrected | edited, fixed, modified | A value a person changed after it was in the charts (chip). |
| Changes | history, audit, versions | v1.1. Who corrected, deleted or restored what, when and why (`contracts/CORRECTIONS.md`). |
| Show Doctor (the button, both platforms), Doctor Mode (the screen) | Doctor view, Share with doctor | One tap on "Show Doctor" hands the phone to the doctor. The screen it opens is titled "Doctor Mode". |
| Emergency card | ICE card, medical ID | Blood group, allergies, conditions, medicines, contact. |
| Visit summary | doctor sheet, printout | One A4 page. Button "Print visit summary". |
| Calm Mode, Standard | simple mode, elder mode | The two looks. Choice text: "Calm" and "Standard". |
| Owner, Caregiver, Member, Viewer | admin, editor, guest | The four roles, always capitalised in lists; one-line meaning shown where chosen (section 7). |
| invite | invitation link, join code | Link and QR the owner makes. "Works once, until <date>" |
| sign in / sign out | log in / log out | "Continue with Google" is the only sign-in button. |
| Offline, "Needs a connection", "Available when online" | no network, disconnected | Fixed phrases, section 8. |
| Activity | audit log, history | The list of who added, opened or deleted what. |
| Family setup | admin, management | The screens for people, roles, invites and leave requests (standard mode only). |

Dates, numbers and ranges follow tokens section 9 (e.g. "19 Dec 2026", "150 to 199 mg/dL", "Up 12 since 14 Jun 2026").

## 3. Screen registry (exact screen titles)

ID prefix = flow file. "Level" is the depth in Calm Mode (0 = full-screen step outside the app, T = tab root).
"Spec" lists the file that defines the screen. Titles are the text in the top bar.

| ID | Title (en) | Mode | Level | Spec |
|---|---|---|---|---|
| SI-1 | Welcome | both | 0 | sign-in-and-invites |
| SI-2 | Invite to join family "<Family name>" | both | 0 | sign-in-and-invites |
| SI-3 | Invite problem (one screen, variants) | both | 0 | sign-in-and-invites |
| SI-4 | This app is invite-only | both | 0 | sign-in-and-invites |
| SI-10 | Invite link (scan or paste) | both | 0 | sign-in-and-invites |
| SI-5 | Sign in again | both | 0 | sign-in-and-invites |
| SI-6 | You are no longer in this family | both | 0 | sign-in-and-invites |
| SI-7 | Invite someone | standard | 2 | sign-in-and-invites |
| SI-8 | Invite ready | standard | 3 | sign-in-and-invites |
| SI-9 | Open invites | standard | 3 | sign-in-and-invites |
| CN-1 | What we keep | both | 0 | consent |
| CN-2 | Your family can see this | both | 0 | consent |
| CN-3 | Where your data lives | both | 0 | consent |
| CN-4 | Please read | both | 0 | consent |
| CN-5 | Your privacy | both | 2 | consent |
| CN-6 | Download my data | both | 3 | consent |
| CN-7 | Delete your account | both | 3 | consent |
| FS-1 | About you | both | 0 | family-setup |
| FS-2 | Family | standard | 2 | family-setup |
| FS-3 | Add a person | standard | 3 | family-setup |
| FS-4 | You are adding a child's profile | standard | 3 | family-setup |
| FS-5 | Person page (title = the person's name) | standard | 2 | family-setup |
| FS-6 | Record agreement | standard | 3 | family-setup |
| FS-7 | People and roles | standard | 3 | family-setup |
| FS-8 | Leave requests | standard | 3 | family-setup |
| FS-9 | Leave the family | both | 3 | family-setup |
| FS-10 | Transfer ownership (Owner only) | standard | 3 | family-setup |
| FS-11 | Withdraw consent | standard | 3 | family-setup |
| CM-1 | Choose a look | both | 0 / 3 | calm-mode |
| CM-2 | Lock the app? | both | 0 | calm-mode |
| CM-3 | Home | both | T | calm-mode |
| CM-4 | Whose reports? (sheet) | both | sheet | calm-mode |
| CM-5 | Settings | both | 2 | calm-mode |
| CM-6 | Locked | both | 0 | calm-mode |
| UP-1 | Add a report (sheet) | both | sheet | upload-and-share |
| UP-2 | Who is this for? | both | 2 | upload-and-share |
| UP-3 | Camera access | both | 2 | upload-and-share |
| UP-4 | Scan (Google's ML Kit Document Scanner screens; ours is only the entry) | Android | 2 | upload-and-share |
| UP-11 | Not optimised (label and explanation) | both | 2 | upload-and-share |
| UP-5 | Your pages | both | 2 | upload-and-share |
| UP-6 | Getting ready | both | 2 | upload-and-share |
| UP-7 | Check before saving | both | 2 | upload-and-share |
| UP-8 | Import many | standard | 2 | upload-and-share |
| UP-9 | Saved | both | 2 | upload-and-share |
| UP-10 | Shared to the app | both | 2 | upload-and-share |
| UP-12 | Adding a WhatsApp PDF (help sheet) | both | sheet | upload-and-share |
| VR-1 | Values to check | both | 2 | value-review |
| VR-2 | Check this value | both | 3 | value-review |
| VR-3 | Change this value | both | sheet | value-review |
| VR-4 | Unreadable row | both | 3 | value-review |
| VR-5 | Report checked (rest point after the last value of a report) | both | 3 | value-review |
| DF-1 | Reports | both | T | documents-filters-search |
| DF-2 | Filter (sheet) | both | sheet | documents-filters-search |
| DF-3 | Report (title = the report's type and date) | both | 2 | documents-filters-search |
| DF-4 | Report page | both | 3 | documents-filters-search |
| DF-5 | Edit details | standard | 3 | documents-filters-search |
| TR-1 | Trends | both | T | trends |
| TR-2 | Trend (title = the test name) | both | 2 | trends |
| TR-3 | Point details (sheet) | both | sheet | trends |
| TR-4 | Add a test (sheet) | both | sheet | trends |
| VC-1 | One value (title = the test name) | both | sheet | contracts/CORRECTIONS |
| VC-2 | Correct this value, and the reason step (steps of the VC-1 sheet; from v1.1 the reason step also opens from DF-3) | both | sheet | contracts/CORRECTIONS |
| HC-1 | Changes (v1.1) | both | 2 from More; 3 in Calm, from a report or from Activity | contracts/CORRECTIONS |
| DM-1 | Doctor Mode: Latest results | both | D1 | doctor-mode |
| DM-2 | Doctor Mode: trend (title = the test name) | both | D2 | doctor-mode |
| DM-3 | Doctor Mode: Report page | both | D3 | doctor-mode |
| EC-1 | Emergency card: whose? | both | 2 | emergency-card |
| EC-2 | Emergency card (title = the person's name) | both | 2 or 3 | emergency-card |
| EC-3 | Edit emergency card | standard | 3 | emergency-card |
| EC-4 | About the emergency card | standard | 3 | emergency-card |
| VS-1 | Visit summary | both | 2 | visit-summary |

Trash, Medicines, Insurance, Activity, the remaining Settings rows and "Export the family's records" (Owner only, OD-003) have placement-level specs in `docs/design/mobile/secondary-screens.md` (IDs SC-1 to SC-6); full specs follow in the slice named there. Placement for each is fixed in sections 4 and 5.

## 4. Standard mode (default look)

**Android since STORY-132 (1 January 2027; `look/components.md` section 9):** the bottom bar is Home, Reports, Add, Trends, Family, in one row at every text size. There is no "More": Settings and Activity stand in the sheet behind the person's name on Home, and "Add" takes the place of the floating button. Where the rest of this section says otherwise it describes the look before. Calm is unchanged.

Bottom navigation bar (Android), 4 destinations, fixed order, each icon with a visible label (`type.label`):

| Order | Label | Icon | Root screen |
|---|---|---|---|
| 1 | Home | home | CM-3 Home |
| 2 | Reports | description | DF-1 Reports |
| 3 | Trends | show_chart | TR-1 Trends |
| 4 | More | more_horiz | CM-5 Settings and the family list (see below) |

The first three tabs and their order match Calm Mode, so a person switching looks does not get lost.

Bottom bar and large text (web below 768 px, Android; design-manager, 23 Dec 2026): a tab word is never split or cut. The four tabs stay in one row
while every word fits on one line, down to 320 px at normal text size (no side padding inside a tab). At large text, by the same rule Calm uses
(Android: font scale 1.15 or more, or narrower than 20 text units; web: narrower than 20 text units), they become two rows of two: Home and Reports,
then Trends and More. Each tab is at least 56 high; the reading and focus order does not change.
Add a report: an extended floating action button "Add a report" (icon add) on Home and Reports, for roles who may add.

Person selection: a button at the top of Home, Reports and Trends reads "Showing: <name>" (own person first,
marked "(you)"). It opens the sheet CM-4 "Whose reports?". The choice is stored on the account, not per device (`contracts/S5-B4.md`).

"More" tab contents, in this order (rows 56 dp, icon + word): Family (icon group; FS-2), Activity (history), Changes (edit; HC-1; v1.1, OD-039), Trash
(delete; v1.1), Settings (settings), Help and about (info). A Medicines card appears on Home (icon medication) and on the person page (approved by design-manager). Insurance has no Home card: it is the Reports tab filtered by type "Insurance policy".

Home region order, both looks, web and Android (design-manager, 23 Dec 2026): person button; Show Doctor button; Emergency card button; "Values to check" card (only while a value waits and only if the user may confirm);
out-of-range and key values summary (or the waiting panel); Standard: Visit summary row, Medicines card, Add a report FAB (Calm: see CM-3). Focus order is the same. A region that is not built or not allowed is left out and the next one moves up; until Show Doctor is built, Emergency card follows the person button.

Why "Values to check" is above the results (OD-046, owner, 25 Dec 2026): most reports now have some values accepted
and some waiting, and below the results the only way in was several screens down, with nothing near the top to say that a
value waits. The card is as before (no warning colour or icon, no new words) and results start lower while it shows.
- It shows only while something waits. With nothing waiting it is not there and leaves no room. One other case: when the
  number could not be read, the box with "Try again" stands in the same place. After "Try again" is pressed the box stays
  in place until the new answer comes, so the results do not move up and down again.
- Home knows the new count before it is drawn: the kept count changes only after the server has accepted an answer, and
  only for the person the value belongs to; a failed save changes nothing. So after the last answer the card does not
  show first and then go, moving every result up. The re-read that follows stays the truth.
- The one exception (web, Standard; design-manager, 25 Dec 2026): "Home" is pressed while "Undo" still shows. The answer is
  then sent on leaving, and Home is drawn at once with the old count. When the server accepts, the card goes and the results
  move up once, never while something is pressed. Home does not wait for the answer.
- A later read (a value checked on another device, new values) can still add or remove it, under rule 11 unchanged (only
  while nothing is pressed). v1 keeps no room for it and does not hold it back.
- In the waiting state (11.4 state 3) the waiting panel takes the summary's place and there is no card.
- Web, Standard, 1280 px and wider: the card stands beside the results, level with the top of the summary. Focus order
  is still Emergency card, "Values to check", results. Calm web is one column, card above the results.
- v1.1, only if the family finds the card heavy: one shorter line in place of the card.
Home has no Settings button in Standard and no "Sign out" in either look. Standard: More, Settings; "Sign out" is the last row of Settings. Calm is unchanged: "Settings" in the top bar, "Sign out" last in Settings.

**The web app in the new look (STORY-133, `docs/design/look/components.md` section 9 and 10)** changes this in Standard; Calm keeps what stands below:
- Phone: the bar is **Home, Reports, Add, Trends, Family** (a Viewer has no "Add"). There is no "More". Settings and Activity: press the name on Home, then choose.
  The own account is also behind the initials at the top of Family. The chosen entry is darker and heavier, without a pill.
- Laptop: the button that folds the sidebar and the account stand at its bottom. "Add a report" is a button in the top line of Home and Reports.
- "Emergency card" on Home and on a person's page opens the card of that person; Back returns to where it was pressed.

Web (>= 768 px): a left sidebar; below 768 px a bottom bar with the same four destinations (Calm: its three). Top bar shows the
person button. Names and order of the first three are identical. The owner asked on 1 Jan 2027 for a narrower sidebar with two states and an
account entry (STORY-121):
- From 768 px the Standard sidebar lists **Home, Reports, Trends, Family, Activity** (the owner, 1 Jan 2027, STORY-128). "More" is only on a
  phone and on Android; on a laptop Settings and "Sign out" are in the account. Calm keeps its three. A phone held sideways keeps the bar.
- **Words**: one row each, icon then word; 11 rem wide (Calm: as wide as the longest word). **Icons**: 3.25 rem (Calm about 5). Standard
  starts with icons up to 1024 px and with words above; Calm starts with words. A
  button at the top, "Hide words" or "Show words", changes it; this browser remembers it (`fhr.sidebar`), like the colours.
- With icons only, each button keeps its name for a screen reader and shows it beside the icon on hover and on keyboard focus
  (Escape hides it). The current page has its pill and a ring.
- At the bottom, in both states: a circle with the person's initial, with the name beside it when words show. It opens the
  full name, the Google email, "Settings" and "Sign out". No picture from Google is loaded. The ways above stay as well.
- The sidebar also stands beside the signed-in pages that have no tabs on a phone (Settings and the pages under it; in Calm
  also a report, the emergency card and the Family pages). Every page then starts at one left edge, 20 px beside the sidebar (Calm 16);
  the line length stays 38 rem. Not beside: the pages before Home (consent, "Please read", choosing a look) and the steps of
  adding a report. While an export runs the sidebar is seen and off.

## 5. Calm Mode

Exactly three tabs (REQ-027), bottom bar, tab height 72 dp, icon 32 dp + `type.calm.label`:

| Order | Label | Icon | Root screen |
|---|---|---|---|
| 1 | Home | home | CM-3 Home |
| 2 | Reports | description | DF-1 Reports |
| 3 | Trends | show_chart | TR-1 Trends |

Above the tab bar on all three tabs: one full-width "Show Doctor" button (icon stethoscope, 72 dp, filled), always visible without
scrolling. Top bar: title, and one icon button "Settings" (icon settings, with the word under it) at the right, so
"Appearance" is Home, Settings, Appearance: two taps (STORY-072 AC-5).

Depth map (every route is at most three levels):

```
L1  Home | Reports | Trends                     (tabs; Show Doctor on all)
L2  Home -> Emergency card (EC-1/EC-2)           Reports -> Report (DF-3)        Trends -> Trend (TR-2)
    Home -> Values to check (VR-1)               Home -> Visit summary (VS-1)    Home/any -> Add a report flow (UP-2..UP-9)
    Home -> Settings (CM-5)
L3  Report -> Report page (DF-4)                 Trend -> point details (sheet) -> See on report (DF-4, over the chart as a full-screen sheet)
    Values to check -> Check this value (VR-2)   Settings -> Appearance / Your privacy / Delete / Leave
```

Trends -> More tests -> Trend is level 3. Everything opened from a trend is a sheet, the report page too, so it stays there (OD-037, `contracts/CORRECTIONS.md` section 2).

Not in Calm Mode (by the stories): Family setup (people, roles, invites, leave requests), bulk import, add a person, edit emergency card,
Activity. From v1.1 (OD-039), Changes (HC-1) and Trash are rows in Calm Settings (OD-037, STORY-081), not tabs; in v1 neither is shown anywhere. A person who needs them switches to Standard (Settings, Appearance: two taps). "Leave the family",
"Download my data" and "Delete your account" are reachable from Calm Settings (STORY-068, STORY-087, STORY-088).

## 6. Doctor Mode

Entered with one tap from "Show Doctor" (both platforms; Home in standard, every tab in Calm). Opens for the person
currently shown. Screens DM-1 (first), DM-2 and DM-3, each at most 2 taps from DM-1. No tab bar, no menu, no person switcher, no settings.
Only chrome: a "Back to my app" button (icon arrow_back, with the words) at the top left and the disclaimer footer. Leaving asks for the app lock and Doctor Mode closes to the lock screen after 10 minutes untouched (OD-004, decided 19 Dec 2026). Type tokens `type.doctor.*`.
System Back, the Back gesture and the edge swipe all behave exactly like the on-screen buttons: on DM-2 and DM-3 one level up; on DM-1 the same app-lock exit as "Back to my app". Going to the recents or Home screen also locks the app when it is next opened (the app lock rule); web: the browser Back button acts as "Back to my app". Nothing is editable; no add, delete, confirm, share or review control exists.

## 7. Roles: what each role sees (all four roles see every person; matrix from the PRD)

| Control | Owner | Caregiver | Member | Viewer |
|---|---|---|---|---|
| Add a report, edit, confirm or correct values; v1.1: move a value or a report to Trash | any person | any person | own person | not shown |
| Restore from Trash (v1.1) | anything | own uploads | own uploads | not shown |
| Invite, remove, approve leaving, change roles | yes | not shown | not shown | not shown |
| Add a person (managed) | yes | yes | not shown | not shown |
| Edit person details | any | any | own person | not shown |
| Show Doctor, Emergency card, Visit summary, Trends, search, filters, See on report | yes | yes | yes | yes |

Role names with one-line meaning (used on invite and role screens): Owner: "Sees and manages everything." Caregiver: "Sees everything and adds reports for anyone." Member:
"Sees everything; adds and changes their own." Viewer: "Can only look." (from `CONSENT.md` C3.)
Rule: a control the person may not use is not shown (not greyed), except in pickers, where a person they may not act for is listed
disabled with a reason line ("The owner and caregivers can add reports for Asha.").

## 8. Shell-level states and shared strings

| Key | English | Where |
|---|---|---|
| common.back | Back | every level-2/3 screen |
| common.tryAgain | Try again | error states |
| common.offlineBanner | Offline. Showing what is saved on this phone. | Banner under the top bar (icon cloud_off + words), all screens, when no connection |
| common.needsConnection | Needs a connection | Any control that cannot work offline |
| common.availableOnline | Available when online | Other people's data offline |
| common.loadFailed | We could not load this. | Error body, with "Try again" |
| common.undo | Undo | Snackbar |
| common.notRecorded | Not recorded | Empty emergency-card fields |
| common.noneRecorded | None recorded | Empty visit-summary sections |
| status.high / low / inRange / noRange / unverified / sourceDeleted | High / Low / In range / No range on report / Unverified / Source deleted | everywhere a value shows |
| disclaimer.footer | see `disclaimer.json` (compliance wording, docs/compliance/DISCLAIMER.md) | footer |
| update.banner | Update available: version <x> | Top of Home, dismissible, one button "Download" (STORY-089); Calm: large button |
| lock.title | Locked | CM-6 |

Offline banner shows words, never only an icon. Update banner appears only for a newer version (GitHub is asked again 24 hours after it last answered). Locked: the lock screen
(CM-6) covers everything and the window is marked secure (no content in the recents thumbnail). Removed from the family: SI-6, local data wiped.

## 9. Entry points from outside the app

- Invite link or scanned QR: opens SI-2 (invite preview), then consent CN-1 to CN-4, then Google sign-in, then join. A person who opened the app from the launcher reaches the same path through SI-10.
- Share from WhatsApp, Gmail, Files: opens UP-10, then UP-2.
- Update banner: opens the release download in the browser.
- Deep links never open health content while the app is locked: the lock screen shows first, then the intended screen.

## 10. Wording for the web to adopt (mobile names win; design-manager re-review mismatches)

| Item | Mobile name (final) | Web should change to |
|---|---|---|
| Optimisation failed, on UP-7 before saving | "We could not make this file smaller." and the chip "Not optimised" afterwards | Replace "Saved as it was; we could not make it smaller." with the mobile sentence; chip name unchanged |
| Last consent screen CN-4 button | "I understand", with the line below it "Next you sign in with Google." | Replace "I understand, continue with Google" with "I understand" plus the same line (the button still opens Google) |
| Reports list paging | Button "Show older reports"; list-opening button "Go to year"; count line "Showing 2026 to 2022. 31 older reports" (pages of 50 reports) | Replace "Show more reports" with "Show older reports", "Jump to year" with "Go to year", and the "Showing 50 of 212 reports" line with the year-range count line (still in words) |
| Entry button | "Show Doctor"; screen "Doctor Mode" | no change |
| Owner-only additions | "Transfer ownership" (FS-10), "Export the family's records" (SC-6) | add both under Family and Your privacy, same words |

The app name is decided: "Family Health Records" (OD-043, 25 Dec 2026), as used in all copy.

## 11. Interim rules for slices 5 and 6 (Android; added 20 Dec 2026)

Owner: mobile-designer. The specs describe the finished product. The slice 5-6 plan (`docs/stories/SLICE5_6_PLAN.md`) builds it in stages, with O1 (nothing auto-accepted), O2-B (scans not recompressed), O4-A (the phone's screen lock is always needed to leave Doctor Mode) and no saved copy of reports until slice 7. Each flow spec has a short "Interim (slice 5-6)" section; the rules that apply to every screen are here. They end when the story named in the table lands.

### 11.1 No button leads nowhere, no state says something untrue
A control appears only in the PR that builds what it opens. Before that it is not shown at all (not greyed), the same as "Show Doctor" in slice 4. Text that promises a later feature is not written either ("coming soon" never appears).

| Control or text | Not shown until | Instead, in the meantime |
|---|---|---|
| UP-1 row "Scan with camera"; "Unfinished scan" Home card | S6-A2 | "Choose a file" is the filled row (UP-1 Interim) |
| UP-1 row "Import many" (Standard); "Save when online" queue | S6-A4 | Save is disabled offline with a reason line (11.2) |
| "Check them" (UP-9, DF-3, Home) and "Check values" (DF-3) | S5-A11 | The line says the values are read and not yet on the charts; no button |
| "Open Trash" in the repeat warning; Trash rows (More, Calm Settings); "Move to Trash" on DF-3 and the "Saved. Undo" snackbar's Trash wording | S6-B5 | Repeat warning has no link (UP-7 Interim). The UP-9 Undo works once S4-8 (trash write path) is on `main` and says "Report removed."; before that no Undo is shown (the web does the same) |
| "Edit details", "Change type" on DF-3 | S5-B10 | Header shows the details as text |
| Search field and Filter button on Reports (DF-1) | S6-B3 and S6-B4 | The list, year headers and "Go to year" only |
| "Show Doctor" (all tabs, Home) | S6-B1 | not shown (as in slice 4). From S6-B1, with no phone screen lock it is replaced by the row "Show Doctor needs a screen lock" (`doctor-mode.md` Interim) |
| "Visit summary" row, "Medicines" card | slice 7 | not shown |
| "Open file" on DF-3 | S5-B9 | not shown |
| "Add a test", "Show as list" on TR-2 | S5-B7 (same PR) | built together |

Every PR's acceptance test lists the controls it adds, and a test for each row above that its control is absent before its PR. The PR that builds the control removes the row's rule.

### 11.2 Offline on Android in slices 5 and 6 (replaces "own person from the saved copy" until STORY-079 and 080 land in slice 7)
There is no saved copy of reports, values or pages yet, so no screen may say "saved on this phone" about them. Rules:
1. What is already on screen stays on screen. Losing the connection never empties or closes a screen.
2. Any load that needs the network and has not finished shows, in the content area (top bar and tabs stay): icon cloud_off, "Needs a connection", the line "Connect to the internet, then try again.", and one button "Try again" (64 dp in Calm, 56 dp otherwise). It does not retry silently in a loop; "Try again" is the only way, plus an automatic retry once when the connection returns.
3. A save, answer or send that cannot work is disabled, and the reason line sits directly under the button in `type.bodySmall` plus `color.onSurface`: "Needs a connection to save." The button enables at once when the connection returns; the line disappears. Nothing typed is lost while the screen is open.
4. Banner (replaces `common.offlineBanner` on Android until slice 7): "Offline. You can see what is already on screen." Key `common.offlineBannerInterim`. After slice 7 the original text returns.
5. Exception: the emergency card of the person's own profile and of profiles they manage is saved on the phone from S5-B3 (team-lead ruling, 20 Dec 2026). See `emergency-card.md`.
6. Nothing is queued for later in slices 5 and 6, except the import queue of S6-A4.
The web is unaffected: it caches nothing and keeps its own "Needs a connection" wording.

### 11.3 Disclaimer footer: one placement rule (S5-B1; the web mirrors it)
`disclaimer.footer` (text in `disclaimer.json`) is the last element of the scrolling content of every screen that shows a value:
1. It is never in a pinned bar, a bottom sheet handle, a snackbar or above the fold of a fixed layout. It never covers, overlaps or hides a value, a button or a chart.
2. It is drawn in `type.bodySmall` (Doctor Mode: `type.doctor.label`; Calm: `type.calm.bodySmall`) in `color.onSurfaceVariant`, left aligned, full width, with `space.5` above it and `space.7` below it.
3. It wraps to as many lines as it needs at 200% font. It is never cut, shortened, ellipsised or put in a scrolling marquee.
4. Short screens: when the content is shorter than the window, the footer sits at the bottom of the window (content area uses a minimum height), not under the last card in the middle of empty space. When the content is longer, it follows the content.
5. Screens with pinned buttons (VR-1, UP-7, EC-2 "Call"; not VR-2 and VR-4, whose answer buttons are never pinned, design-manager, 23 Dec 2026): the scroll area ends with the footer, and the bottom scroll padding equals the pinned bar's height plus `space.4`, so the footer can always be scrolled fully above the buttons.
6. Where it appears: Home, TR-1, TR-2, TR-3 (at the end of the sheet content), VR-1 to VR-4, DF-3, DF-4, DM-1 to DM-3, EC-2, VS-1. Not on: UP-1 to UP-7 and UP-9 (values are not yet charted), CM-x, SI-x, CN-x.
7. TalkBack reads it last, as a plain text element, not as a heading.

### 11.4 "Values waiting" state (O1: every value waits for a person)
With null thresholds nothing is auto-accepted, so after the first upload every value is `pending` and nothing reaches Trends, Home, Doctor Mode or a report's value list as a checked value. No screen may then say "No results yet", "No results recorded" or "0 values added". The order of states for any person is:
1. No reports at all: "No reports yet" (existing).
2. Reports saved, but no values read from any of them (photos, handwritten, nothing found): "No results to show" No button except "Add a report" for those who may add.
3. Values read, none checked yet (the waiting state): "<n> values to check" For people who may confirm: main button "Check them", or "Check it" for one value (VR-1; hidden until S5-A11). For others: "Waiting for <name> to check them." where <name> is the person the reports are for if they have an account and may confirm, otherwise the family's owner. No button.
4. Some values checked: the normal screen, plus the "Values to check" card (Home region 4, above the results) while any still wait. On TR-2, under the legend, the line "<n> more to check" (one string with the web).
Plural keys use ICU plural rules ("1 value ... is waiting"). The waiting line uses `type.body` (Calm `type.calm.body`) with an icon `pending_actions` and the words; it is a plain panel on `color.surfaceContainer`, not an error and not a warning.
Applies to: Home (CM-3 regions 5, 6), TR-1 and TR-2, UP-9, DF-3 (existing banner), DM-1 (own wording, `doctor-mode.md`).
