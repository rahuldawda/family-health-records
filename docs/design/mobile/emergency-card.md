# Flow: emergency card

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.emergency.*`. Consent copy: `docs/compliance/CONSENT.md` C7.

Purpose: blood group, allergies, conditions, medicines and one contact, readable in two taps and offline, by someone who may be in a hurry.

Stories: STORY-050 (data and editing), STORY-051 (two taps, offline), STORY-030 (read in Doctor Mode), STORY-090 (disclaimer), STORY-079/080 (offline cache), STORY-059 (who may edit).

## Screens

| ID | Title | One main action |
|---|---|---|
| EC-1 | Emergency card: whose? | pick a person (rows are the actions) |
| EC-2 | Emergency card (title = the person's name) | Call (the contact) |
| EC-3 | Edit emergency card | Save |
| EC-4 | About the emergency card (C7) | Save / Continue |

Two taps (STORY-051 AC-1): from Home, tap 1 "Emergency card", tap 2 the person's name. If the family has one person, or the user's own is the only person they can reach, tap 1 opens EC-2 directly. Counted from the unlocked app's Home (B-Q10, a team-lead position: no lock-screen access in the MVP).

### EC-1 Whose?
List of people, own person first marked "(you)", 72 dp rows with name and age. Offline: other people appear disabled with "Available when online", except profiles the user manages, whose emergency card is saved on the phone (OD-007, decided 19 Dec 2026). Title "Emergency card". No other controls. Calm: large names, initials circle plus name.

### EC-2 Emergency card
Regions, top to bottom, big and plain (`type.title`/`type.headline`; Calm `type.calm.*`; scales to 200% without clipping):
1. Header: person's name and age; line "Last updated 19 Dec 2026" (STORY-051 AC-2; offline it reads the saved copy's date).
2. Blood group: label "Blood group", value in `type.value` (36 sp; Calm 44 sp), e.g. "O+" or "Unknown" or "Not recorded".
3. Allergies: label "Allergies" and a list of items, one per line, each in `type.body`; empty: "Not recorded" (never "No allergies"; STORY-050 AC-6).
4. Conditions: same.
5. Medicines: same (typed text for the MVP; not linked to prescriptions, STORY-050 out of scope).
6. Emergency contact: name, relationship, phone number as text, and the main button "Call <name>" (filled, 64 dp, icon call) which opens the phone dialler with the number (the user presses dial; the app does not place the call itself).
7. For editors only: outlined button "Edit card" (EC-3). Not in Calm Mode (STORY-050 edge: editing is not part of Calm tabs).
8. Footer: `disclaimer.footer`. The card is "readable without explanation" for a doctor (STORY-051 edge).
No card yet: "No emergency card yet" with, for editors, the main button "Add emergency card" (standard mode) and, for others, no button. Calm Mode with no card: "No emergency card yet. Ask <owner or caregiver> or switch to Standard to add one."
Keys `m.emergency.card.*`.

### EC-3 Edit emergency card (standard mode, editors only)
Fields (label above each, 56 dp): "Blood group" (list: A+, A-, B+, B-, AB+, AB-, O+, O-, Unknown; fixed list, no typing), "Allergies" (add one at a time with "Add allergy"; each item has "Remove" with undo snackbar), "Conditions" (same), "Medicines" (same, typed text, with a hint "Type each medicine on its own line"), "Emergency contact name", "Relationship", "Phone number" (phone keyboard; validation "Enter a phone number"). Empty fields are allowed; all can be empty and saved; they then show "Not recorded". Main "Save". Needs a connection in the MVP: offline the form shows "Needs a connection to save" and keeps what was typed (STORY-050 offline edge). Save failure keeps the typed values with "We could not save. Try again."; nothing is half-saved. Unsaved leave: the draft is kept for the session, no "are you sure?".

### EC-4 About the emergency card (C7, shown before the first save by that person)
Body (CONSENT.md C7): "This card shows your blood group, allergies, conditions, medicines and one contact person. Your own card, and the cards of people you look after, are saved on your phone so they work without internet. Anyone holding your unlocked phone may be able to open them. The saved copy is locked, and the app removes it when you sign out. The contact person is someone you choose. Please tell them you have added their name and number." Row "I have told them" (unticked). Buttons: main "Save", text "Skip for now" (skips the contact fields). When the card is for another person (caregiver editing for a parent), the first word becomes that person's name in the copy ("Asha's card shows ...") and the tick reads "<Asha> knows I added this contact" (pending compliance wording).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | EC-2 "No emergency card yet" as above. Empty fields: "Not recorded". Offline with nothing saved: "Not available offline yet" |
| Loading | Header shows at once; fields show "Loading..." text (static); if the saved copy exists, it is drawn immediately and refreshed |
| Error | Damaged saved copy: "Not available offline" (never partial data). Load failure: `common.loadFailed` with Try again. Dialler unavailable: "This phone cannot make calls. The number is: <number>" |
| Offline | Own card, and the card of any person the user manages (OD-007), opens from the saved copy in two taps with "Last updated <date>" (STORY-051 AC-2). Other people: "Available when online" (STORY-051 AC-3). Editing: "Needs a connection". Web has no offline mode in the MVP |
| Locked | The app must be unlocked first (no lock-screen access in the MVP, B-Q10). After 5 minutes in the background the lock screen shows, then the same card. The window is secure (blank thumbnail) |
| No permission | Every role views any card read-only. Edit buttons exist only for Owner and Caregiver (any person) and Member (own person). Viewer and Member-on-another-person see no Edit control. Calm Mode has no edit control for anyone |

## Calm Mode variant
Home has a large "Emergency card" button (STORY-051). The card is read-only, large, with the "Call" button. Level 2 (EC-1 or EC-2 from Home). Doctor Mode may link to it (see `doctor-mode.md`).

## Accessibility
Each section is a heading plus content; TalkBack reads blood group and allergies first (they come first visually). The Call button label: "Call <name>, <relationship>, button". Phone number is real text (selectable). 48 dp targets; 200% font: sections stack and scroll, the Call button stays pinned. Do not rely on colour: allergies are not drawn in red; the heading words carry the meaning. Fixed blood group list is a single picker with spoken options.

## Decisions
- OD-007 (decided 19 Dec 2026): offline, the own profile is cached, and the emergency card (only) of profiles the user manages. Nothing else of other people is cached. The web caches nothing.
- Two-taps counting (B-Q10) is a team-lead position: counted from the unlocked Home, no lock-screen access in the MVP.
- Compliance wording for the "I have told them" tick when editing for someone else is still to be supplied by compliance-reviewer (not an owner decision).

## Interim (slice 5-6) (added 20 Dec 2026; S5-B2, S5-B3)

Build details for S5-B3 (keys, test ids, OD-023 sizes, 200% text, TalkBack order) are fixed in `docs/design/reviews/s5-b3-emergency-offline.md` (design sign-off, 21 Dec 2026); where they differ from this section, that file wins for S5-B3.

Team-lead ruling, 20 Dec 2026: the card's offline copy is pulled forward into S5-B3 (STORY-051 AC2 and AC3), so the EC-4 sentence "It is saved on your phone so it works without internet." is true when the card ships and stays as written. Everything else in slice 5 is offline-limited (NAVIGATION 11.2); the card is the one exception, because it is the screen opened in a hurry with no signal. This section is written on that basis; if the pull-forward does not happen, the team lead tells the design-manager and EC-4 and the Offline row change before S5-B3 builds.

### What is saved on the phone
- The card of the person's own profile, and the cards of profiles they manage (OD-007). Nothing else of other people (their cards read "Available when online").
- The copy is written when the app has a connection and the card is first opened, on every later online open, and right after the person saves an edit (EC-3). It is replaced as a whole or not at all; a half-written copy is never shown.
- It is removed on sign out, on removal from the family, and when the person is no longer managed (existing wipe rules, SI-6).
- The copy is not shown when the app is locked (CM-6 first).

### EC-2 states in S5-B3
| State | What is on screen |
|---|---|
| Online, loaded | Header "Last updated 19 Dec 2026" (the card's own date, STORY-051 AC2). No other line. |
| Offline, copy saved | Same card, plus the offline banner (the Android interim banner does not apply here: on this screen the banner reads "Offline. This card is saved on your phone." key `m.emergency.offlineBanner`). "Last updated 19 Dec 2026" is the date of the saved copy, so a doctor can see how old it is. |
| Offline, nothing saved yet | "This card is not saved on your phone yet." and "Connect to the internet once and open it, then it will work without internet." No button except Back. (Replaces "Not available offline yet".) |
| Saved copy damaged or unreadable | "This card could not be opened from your phone. Connect to the internet and try again." with "Try again". Never partial data. |
| Could not write the copy (storage full, error) | Small line under the header, `type.bodySmall` plus icon info: "This card could not be saved on your phone. It will not open without internet." with "Try again". The online card is shown normally. This line is the only way the "saved" promise is ever withdrawn on screen. |
| Another person, offline | EC-1 row disabled, line "Available when online". |
| Card edited on another phone | This phone shows its older copy offline, with its date; online it refreshes. No message. |

### EC-4 copy
Mobile EC-4 keeps the C7 text unchanged. The web variant says the card is not stored on the computer (the web caches nothing; web-designer's file). The tick for editing another person's card ("<Asha> knows I added this contact") is still pending compliance (S5-B2).

### EC-1 and the Home entry in S5-B3
- Home "Emergency card" button (outlined, 64 dp, icon emergency) shows in both looks and every role, right after Show Doctor (NAVIGATION, Home region order). It opens EC-1, or EC-2 directly when only one person can be reached.
- The Calm entry is the same button; level 2.
- "Call <name>" is the main action of EC-2 and works offline (the dialler needs no data).

### EC-3 Edit (S5-B2) interim
Standard only, as before. Offline: "Needs a connection to save." under the disabled Save (NAVIGATION 11.2) and what was typed stays while the screen is open. After a successful save the saved copy is replaced (above) before the screen closes, so "Last updated" is correct at once.
"Not recorded" shows for every empty field, never "None" or "No allergies".
