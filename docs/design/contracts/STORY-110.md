# UI contract: agree again, and "This app needs an update" (STORY-110)

Owner: design-manager. Date: 23 Dec 2026. Same ids, order and English on web and Android. Follows the look the person chose: Calm uses its type sizes and 64 dp buttons.
The compliance-reviewer confirms the words marked (C) before the build. The published consent texts themselves are not changed here.

## 1. Agree again: three screens
CN-1, CN-2 and CN-3 as today, with these differences. CN-4 is not part of it. Tabs, Settings and Home are not drawn.

| Part | Id | Screens | English |
|---|---|---|---|
| Step line | `consent-step` | all | Step {{n}} of 3 |
| Title (h1, focus on arrival) | `consent-again-title` | CN-1 | We changed our privacy policy |
| Line 1 (C) | `consent-again-family` | CN-1 | Your family can still see your reports and details, as you agreed before. |
| Line 2 | `consent-again-why` | CN-1 | To keep using the app, please read these three pages and agree. |
| Then the CN-1 text | | CN-1 | "What this app keeps about you" becomes an h2 |
| Main button (filled) | `consent-next`, `consent-agree` | | CN-1 and CN-3 "Continue"; CN-2 "I agree", after the tick |
| Refuse | `consent-not-now` | all | Not now |
| Line under it | `consent-again-not-now-line` | all | You are signed out, and we ask again when you sign in. |
| Same line, Android | same | all | You are signed out, and anything saved on this phone is removed. We ask again when you sign in. |
| Back | `consent-back` | CN-2, CN-3 | Back |
| Heading (h2) | `consent-again-data` | all | Your data |
| Row 1 | `consent-again-download` | all | Download my data |
| Row 2 | `consent-again-delete` | all | Delete my account |

- "No, do not join" (`consent-decline`) is never drawn for a member.
- Order on every screen: text, tick row (CN-2), main button, "Not now" with its line, "Back", 32 dp gap, "Your data" with its two rows. That is also the focus order. "Not now" is outlined on CN-2 and a text button on CN-1 and CN-3, as today.
- The two rows look like the rows in "Your privacy" (72 dp, icon and words). "Delete my account" is not in the error colour here: it only opens CN-7, where "Keep my account" is the main button.
- The agreement is recorded once, when "Continue" on CN-3 is pressed. "Not now" on CN-3 records nothing, even after "I agree" on CN-2.
- Android: the emergency card stays reachable from these screens, as on the CN-4 step (`S5-B5.md`): `consent-again-emergency`, "Emergency card", between "Back" and "Your data".
- Android system Back on CN-1 leaves the app and does **not** sign out (today it means "Not now"). On CN-2 and CN-3 it goes one screen back.
- Web: one column of at most 38rem at every width; no list of steps at 1280.

## 2. "This app needs an update" (AC7)
Shown in place of section 1 when the app does not hold the current text. It never asks for agreement.

| Part | Id | Android | Web |
|---|---|---|---|
| Title (h1, focus) | `update-needed-title` | This app needs an update | This page needs an update |
| Body | `update-needed-body` | We changed our privacy policy. This version of the app does not have the new text. Install the new version, then we ask you to read it and agree. | We changed our privacy policy. This page does not have the new text. Load the page again, then we ask you to read it and agree. |
| Line (C) | `consent-again-family` | as in section 1 | as in section 1 |
| Main button (filled) | `update-needed-get` | Download the new version | Load the page again |
| Help line | `update-needed-help` | If this does not help, ask the person who invited you. | the same |
| Text button | `update-needed-signout` | Sign out | Sign out |
| "Your data" and its rows | as in section 1 | the same | the same |

- "Download the new version" goes where STORY-089's "Download" goes. The longer label keeps it apart from "Download my data" on the same screen.
- When the person comes back with the new version, section 1 shows by itself. If nothing changed, this screen stays; it never goes round in a loop.
- Android: the emergency card as in section 1, before "Your data".

## 3. The two rows
- "Download my data" opens CN-6, "Delete my account" opens CN-7. They are the same screens as in Settings, and work before the person agrees.
- Back, "Keep my account" and the end of a download return to the same screen, with focus on the row that was pressed. The tick on CN-2 is empty again. Nothing is recorded.
- After a confirmed deletion the normal "Request received" screen follows.
- "Download my data first" on CN-7 works here too and returns to CN-7.
- **Open for the team lead: the owner, and a person who looks after others.** CN-7 stops them with "Transfer ownership" or "Go to Family". Those screens lie behind this gate, so today's design would force them to agree before they can leave. Recommendation: these two buttons open only the screens they need (FS-10, and the person page with hand over and withdraw consent) and return to CN-7.

## 4. States

| State | Agree again | Needs an update |
|---|---|---|
| Loading | Home is not drawn while the app checks ("Loading...") | the same |
| Saving | CN-3 main button "Saving...", `aria-disabled`; "Not now" and the rows wait too | none |
| Save failed | CN-3: "We could not save your answer. Try again." The tick and the screen stay | none |
| Text changed while reading | the screens start again at CN-1, tick empty | when the app lacks the newer text |
| Offline at start | not shown; the app opens as before | not shown |
| Connection lost here | main button on CN-3 and both rows `aria-disabled` with "Needs a connection"; reading, Back and "Not now" work | both rows and the main button the same |
| Locked (Android) | lock screen first, then the same screen | the same |
| No permission | every role is asked | every role |
| Empty | not shown when nothing changed | |

At 200% text everything scrolls as one page; nothing is pinned.

## 5. After "Keep my account" (STORY-088 AC12)
The same consent screens run there with the note "Your account is kept. Please read and agree again to use it." That person withdrew before, so the title and Lines 1 and 2 of section 1 are **not** shown: the family cannot see their records. The refuse button is "Not now" there too, and never "No, do not join".

## 6. Open for the compliance-reviewer
1. The two sentences marked (C).
2. CN-2 says "If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person." A member has already joined. Suggested for the next version of the text: "If you do not want a certain person to see your reports, ask the owner to remove that person. You can also leave the family or delete your account." Until then the published sentence stays, because the screen must show the text that is recorded.

## 7. Keys
New: `consent.again.step`, `.title`, `.family`, `.why`, `.notNow`, `.notNowPhone`, `.data`; `consent.update.title`, `.titleWeb`, `.body`, `.bodyWeb`, `.get`, `.reload`, `.help`.
Reused: `common.notNow`, `common.back`, `common.continue`, `consent.family.agree`, `privacy.exportMine`, `privacy.delete`, `del.keptAgree`, `disclaimer.saving`, `disclaimer.saveFailed`, `home.signOut`, `family.needsConnection`, and the Home button's key for the emergency card.
