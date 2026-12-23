# UI contract: agree again, and "This app needs an update" (STORY-110)

Owner: design-manager. Date: 23 Dec 2026. Same ids, order and English on web and Android. Follows the look the person chose; sizes in section 3c.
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
| Line under it | `consent-again-not-now-line` | all | If you choose "Not now", you are signed out. We ask again when you sign in. |
| Same line, Android | same | all | If you choose "Not now", you are signed out, and anything saved on this phone is removed. We ask again when you sign in. |
| Back | `consent-back` | CN-2, CN-3 | Back |
| Heading (h2) | `consent-again-data` | all | Your data |
| Row 1 | `consent-again-download` | all | Download my data |
| Row 2 | `consent-again-delete` | all | Delete my account |

- `consent-again-family` is drawn only when the server says that the family can see the records (`family_can_see`, AC17), here and in section 2.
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

### 2a. Adding a person is refused because the consent text is out of date

When: `create-profile` answers `consent_missing`. The person is adding someone (adult or child), and the consent text this copy of the app showed for that person is not the current one, so no consent is recorded. It can happen while the app is open, or when the check at start could not run.

| Part | Id | Android | Web |
|---|---|---|---|
| Title (h1, focus) | `update-needed-title` | This app needs an update | This page needs an update |
| Line 1 | `update-needed-not-saved` | Nothing was saved. {{name}} was not added. | the same |
| Line 2 (C) | `update-needed-body` | We changed the consent text for adding a person. This version of the app does not have the new text. Install the new version, then add {{name}} again. | We changed the consent text for adding a person. This page does not have the new text. Load the page again, then add {{name}} again. |
| Main button (filled) | `update-needed-get` | Download the new version | Load the page again |
| Help line, not for the owner | `update-needed-help` | If this does not help, ask the person who invited you. | the same |
| Text button | `update-needed-back` | Back | Back |

- The same words for an adult and a child. Not the error look. Sizes as in section 3c.
- Never "Try again": the server would refuse it again. "Back", also Android system Back, goes to the Family list, not to the filled form.
- Not drawn: "Sign out", "Your data", `consent-again-family`. The person has agreed to the privacy policy and can go on using the app.
- Only for a definite `consent_missing`. When no answer came, `LOST-ANSWERS.md` section 5 holds.
- Offline: the main button is off, with "Needs a connection"; "Back" works.

### 2b. Joining with an invite is refused because the consent text is out of date

When: `redeem-invite` answers `consent_outdated` (not `consent_missing`), on the way in with an invite, after Google. The person has no account yet. The screen comes in place of the "joining" step.

| Part | Id | Android | Web |
|---|---|---|---|
| Title (h1, focus) | `update-needed-title` | This app needs an update | This page needs an update |
| Line 1 | `update-needed-not-joined` | You have not joined yet. Your invite was not used. | the same |
| Line 2 (C) | `update-needed-body` | We changed our privacy policy. This version of the app does not have the new text. Install the new version, then tap your invite link again. | We changed our privacy policy. This page does not have the new text. Load the page again, then open your invite link again. |
| Line 3 | `update-needed-link` | The link is in the message your family sent you. | the same |
| Main button (filled) | `update-needed-get` | Download the new version | Load the page again |
| Help line | `update-needed-help` | If this does not help, ask the person who invited you. | the same |
| Text button | `update-needed-back` | Back | Back |

- Never "Try again", "Sign-in did not work" or "This invite can't be used": the server would refuse again, and the other two sentences are not true.
- **Web: the button loads the start page (`/`) fresh, not `/join`.** The page takes the invite code out of the address when it opens, so `/join` loaded again would say "This invite can't be used". The start page has the field for an invite link.
- "Back", also Android system Back, goes to the sign-in screen. The session on this device is dropped, as after any join that did not work.
- Not drawn: "Sign out", "Your data", `consent-again-family`, the emergency card. There is no account.
- Not the error look. Sizes as in section 3c; nobody has chosen a look yet, so Standard.
- Offline: the main button is off, with "Needs a connection"; "Back" works. When no answer came, this screen is not shown.
- QA checks that "Your invite was not used" is true: after the refusal the same link works with the current text. If the 7 days ended meanwhile, the existing "This invite has expired; ask for a new one" shows.

### 2c. "Download the new version" on Android (sections 2, 2a and 2b)
- It opens the download address of the new version in the browser, the same one as "Download" in STORY-089 (criterion 3; ADR-009, decision 4). **Never a store page**: the app is not in a store, people install it from the download.
- While the app has no such address, the button is not drawn, and the help line reads: "Ask the person who invited you for the new version." The family owner has nobody to ask, so in sections 2 and 2a the owner sees no help line then.

## 3. The two rows
- "Download my data" opens CN-6, "Delete my account" opens CN-7. They are the same screens as in Settings, and work before the person agrees.
- Back, "Keep my account" and the end of a download return to the same screen, with focus on the row that was pressed. The tick on CN-2 is empty again. Nothing is recorded.
- After a confirmed deletion the normal "Request received" screen follows.
- "Download my data first" on CN-7 works here too and returns to CN-7.
- The buttons "Transfer ownership" and "Go to Family" open only what is needed and return to **this** screen, not to CN-7 (team lead, 23 Dec 2026). Reason: CN-7 would still show "You are the owner", which is no longer true.

### 3a. An owner with other members (AC15; team lead, 23 Dec 2026)
"Transfer ownership" on CN-7 opens FS-10 alone: "Back" and the FS-10 parts, no tabs, no menu. Going back or finishing returns to the screen from section 1 or 2 that the person came from, with focus on "Delete my account".
After a transfer that screen shows one line between the heading "Your data" and the rows, so that nobody thinks the account is already gone:
`consent-again-can-delete` (`role="status"`, also the description of the Delete row): "{{name}} is now the owner. You can delete your account now." After "Done" in 3b the same line reads "You can delete your account now." It goes when the person leaves the screen.

### 3b. An owner who looks after people (AC16)
"Go to Family" on CN-7 opens this list alone, no tabs, no menu. It returns like 3a.

| Part | Id | English |
|---|---|---|
| Back | `held-back` | Back |
| Title (h1, focus on arrival) | `held-title` | Family |
| Line | `held-body` | You look after these people. Choose each one, then hand them over or withdraw consent. |
| One row per person who holds up the deletion | `held-row-<id>` | name, "Age {{age}}", chevron; opens the person page below |
| Second line, invite not used yet | `held-invited-<id>` | Waiting for {{name}} to join |
| Second line, child not approved yet | `held-waiting-<id>` | Waiting for the owner to approve |
| When nobody holds it up any more (`role="status"`, under the list) | `held-can-delete` | You can delete your account now. |
| Line under it, only while a withdrawal can be undone | `held-undo-first` | If you made a mistake, undo it before you leave this page. After that, you can undo only when you have agreed. |
| Main button (filled), at the same time | `held-done` | Done |

**A person whose consent was just withdrawn stays in the same place in the list.** The row is no longer a button. It becomes a group with, from top to bottom:
1. the name (`type.title`) and "Age {{age}}";
2. the chip "Being deleted" (`held-withdrawn-<id>`), icon and words as in Family;
3. the line `held-undo-until-<id>`: "Consent withdrawn. You can undo this until {{date}}." with the server's date and time, in the body size;
4. the button `held-undo-<id>` "Undo withdrawal", outlined, full width, 16 dp below the line. Its accessible name is "Undo withdrawal, {{name}}".

- **List opened from "This app needs an update" (section 2): "Undo withdrawal" is not drawn** (team lead, 23 Dec 2026). In its place, under the "Consent withdrawn" line, stands `held-undo-update-<id>`: Android "To undo it, install the new version of the app first."; web "To undo it, load the page again first." The line `held-undo-first` is not drawn either. The same line is drawn on FS-11 above "Withdraw consent", so that the person knows before they press.
- The list shows withdrawn people from the server, not from memory: they are there again after the app was closed, until the undo time has passed.
- After "OK" on FS-11 the focus goes to the person's name in this list, not to "Undo withdrawal", so that a second tap does not start the undo.
- "Undo withdrawal" opens the FS-6 (adult) or FS-4 (child) steps, as STORY-101 AC10 says. It is not one tap. Saved, or left with "Nothing was changed. The withdrawal stands.": back to this list. After an undo the row is normal again, and "Done" with its lines goes.
- The list does not close by itself when nobody is left to deal with; the person presses "Done". Otherwise the undo would vanish at the moment it is needed.

**The person page here** (FS-5, less than usual): "Back" (to the list), the name (h1), age, then only these:

| Part | Id | English | For |
|---|---|---|---|
| Button (outlined) | `held-invite` | Invite {{name}} to join | adult, no open invite |
| Line under it | `held-invite-help` | {{name}} joins with their own Google account. After that, you make {{name}} the owner. | the same |
| Line instead of both | `held-invited` | Waiting for {{name}} to join | adult, invite not used yet |
| Button (outlined, error colour), last, 32 dp below | `held-withdraw` | Withdraw consent | adult or child; opens FS-11 |
| Button (outlined, error colour) instead of it | `held-decline` | Decline | child not approved yet; opens the FS-4 decline step, "Decline and delete? ..." |

"Invite {{name}} to join" opens SI-7 with this person already chosen; the "for a person" tick and the list of people are not drawn. When the link is ready, "Back" goes to the list.

### 3c. Sizes
Standard sizes are the ones each screen has today. **Calm:** FS-4, FS-6, FS-10, FS-11 and SI-7 were never drawn in Calm. When a person who chose Calm opens them from here, they use Calm sizes too. Text wraps, nothing is cut, and the page scrolls.

| Part | Standard | Calm |
|---|---|---|
| Title (h1) | `type.headline`, 32 / 40 | `type.calm.headline`, 36 / 44 |
| Headings (h2), names in a row | `type.title`, 20 / 28 | `type.calm.title`, 26 / 34 |
| Text, tick and radio lines, status lines | `type.body`, 18 / 28 | `type.calm.body`, 22 / 32 |
| Step line, line under "Not now", age, chip, reason and help lines | `type.bodySmall`, 16 / 24 | `type.calm.bodySmall`, 20 / 28 |
| Button text | `type.label`, 17 / 24 | `type.calm.label`, 20 / 28 |
| Filled and outlined buttons, fields | 56 dp high | 64 dp high |
| Text buttons ("Not now", "Back", "Cancel", "Sign out") | 48 dp | 64 dp |
| Rows: "Your data", people, ticks, radio | at least 72 dp | at least 80 dp |
| Icons; radio mark | 24; 24 | 32; 28 |
| Between two targets; between sections; before "Your data" | at least 8; 24; 32 dp | at least 16; 24; 32 dp |

**The same sizes hold for STORY-088 AC13 and AC14**, when these screens are opened from "Delete my account" in Settings, and for every Family screen reached from there. A person who chose Calm never lands on a Standard-size screen.

The full Family list (FS-2) in Calm: the same parts, words, ids and order as in Standard, in one column, at every width.

| Part of the full list | Calm |
|---|---|
| "Back" | text button, 64 dp high, 20 / 28 |
| Title "Family" | 36 / 44 |
| Person row | at least 80 dp high, 12 dp above and below the text, 16 dp at the sides |
| Name and "(you)" | 26 / 34, on its own line |
| "Age {{age}}" | 20 / 28, on the line below the name |
| Chips ("No phone", "Being deleted", "Waiting for the owner to approve") | 20 / 28, on the line below the age; icon 24; the words wrap inside the chip |
| "Only you are here so far", "Your request was declined", "Needs a connection" | 22 / 32 |
| "Invite someone", "People and roles", "Leave requests" | outlined, 64 dp high, full width, 20 / 28, 16 dp apart |
| "Add a person" | filled, 64 dp high, full width, 32 dp below the outlined buttons |

The Calm tabs and "Show Doctor" are not drawn on these screens. "Back" on the list goes to the delete screen it was opened from.

The published consent text on CN-1 to CN-3, FS-4 and FS-6 uses the text size of the look.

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

The screens of 3a and 3b:

| State | Behaviour |
|---|---|
| Loading | "Loading family..." under the title; "Back" works |
| Load failed | "We could not load your family. Try again." with "Try again"; "Back" works |
| Offline | what is drawn stays; every action `aria-disabled` with "Needs a connection"; "Back" and "Done" work |
| An action failed | the message of that screen ("Nothing was changed. Try again."); nothing moves |
| Undo refused | too late, already undone or not allowed: the FS-11 words, then the list, read again |
| Undo refused because the app has older words (STORY-101 AC10) | title "This app needs an update" and "Nothing was changed. The withdrawal stands.", with the section 2 main button and "Back" to the list |
| Empty | nobody on the list any more: `held-can-delete` and "Done" only, without the line `held-body` |
| Locked (Android) | lock screen first, then the same screen |
| No permission | no longer the owner (for example, transferred on another device): "Only the owner can do this" with "Back" |

At 200% text everything scrolls as one page; nothing is pinned.

## 5. After "Keep my account" (STORY-088 AC12)
The same consent screens run there with the note "Your account is kept. Please read and agree again to use it." That person withdrew before, so the title and Lines 1 and 2 of section 1 are **not** shown: the family cannot see their records. The note shows every time these screens come to a person who withdrew before, also at a later sign-in. The refuse button is "Not now" there too, and never "No, do not join".

## 6. Open for the compliance-reviewer
1. The sentence marked (C). It is **one** sentence, used on two screens (sections 1 and 2); no second sentence was meant. `consent-again-why` and the "Not now" lines need no compliance answer, but the Android line says that anything saved on the phone is removed: QA checks that this is true.
2. CN-2 says "If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person." A member has already joined. The compliance-reviewer's words for the next version of the text: "If you do not want a certain person to see your reports, do not join this family, or ask the owner to remove that person. If you are already in the family, you can also ask to leave it, or delete your account." Until then the published sentence stays, because the screen must show the text that is recorded.
3. Line 2 of section 2a: confirmed by the compliance-reviewer on 23 Dec 2026, with "the consent text for adding a person", because for an adult it is that adult who agrees, not the person adding them. "Nothing was saved" (Line 1) already says that no consent was recorded. Closed.
4. Line 2 of section 2b: the first two sentences are those of section 2. New is only the last one, "then tap your invite link again" ("then open your invite link again" on the web). Confirmed as written by the compliance-reviewer on 23 Dec 2026, only for `consent_outdated`. Closed.

## 7. Keys
New: `consent.again.step`, `.title`, `.family`, `.why`, `.notNow`, `.notNowPhone`, `.data`, `.transferred`, `.canDelete`; `consent.held.body`, `.invited`, `.undoFirst`, `.undoFor` (the accessible name), `.undoUpdate`, `.undoUpdateWeb`, `.invite`, `.inviteHelp`; `consent.update.title`, `.titleWeb`, `.body`, `.bodyWeb`, `.addBody`, `.addBodyWeb` (section 2a), `.notJoined`, `.joinBody`, `.joinBodyWeb`, `.joinLink` (section 2b), `.askNew` (section 2c), `.get`, `.reload`, `.help`.
Reused: `common.notNow`, `common.back`, `common.continue`, `consent.family.agree`, `privacy.exportMine`, `privacy.delete`, `del.keptAgree`, `disclaimer.saving`, `disclaimer.saveFailed`, `home.signOut`, `family.needsConnection`, `family.list.title`, `family.list.age`, `family.list.waiting`, `family.loading`, `family.loadFailed`, `family.nothingChanged`, `family.agree.notSaved`, `family.ownerOnly`, `family.withdraw.*`, `family.child.decline*`, `export.doneButton`, and the Home button's key for the emergency card.
