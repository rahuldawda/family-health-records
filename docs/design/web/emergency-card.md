# Web flow: emergency card

Layout C (OD-034, OD-035, 22 Dec 2026): the look of every screen here is `docs/design/web/layout-c.md` (and `appearance.md` for colours and
light or dark). Where this file describes cards, borders, chips, fonts or colours differently, those files win.

Owner: web-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Starting point: `docs/design/mobile/emergency-card.md` (EC-1 to EC-4; copy and keys `m.emergency.*` unchanged). Consent copy: `docs/compliance/CONSENT.md` C7. Names: `docs/design/NAVIGATION.md`. Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.emergency.*`.
Stories: STORY-050 (AC-6 and AC-7 have web form tests), STORY-051 (AC-5: two clicks on web; "web has no offline mode in the MVP"), STORY-030, STORY-090, STORY-059.

Purpose: blood group, allergies, conditions, medicines and one contact, readable in two clicks by someone in a hurry. On web it is online only (ADR-006 item 8). Decided (OD-007): the web caches nothing; the offline copy of a managed profile's card is Android only. No lock-screen access in the MVP.

## Two clicks (STORY-051 AC-5)
Click 1: "Emergency card" (Home button, or the person page row). Click 2: the person's name in EC-1. If the family has one person, or only one person is reachable, click 1 opens EC-2 directly. Counted from Home once signed in.

## Screens and layout

### EC-1 Emergency card: whose?
List of people, own first "(you)", rows 72 px with name and age; each row is a link. Title "Emergency card". No other controls.

| Width | Layout |
|---|---|
| 360 | List rows, full width |
| 768 | 38rem column of rows |
| 1280 | Same 38rem column; no preview panel (it would duplicate EC-2) |

### EC-2 Emergency card (title = the person's name)
Regions: header (name, age, "Last updated 19 Dec 2026"); Blood group (label and value in `type.value` 36 px, e.g. "O+", "Unknown" or "Not recorded"); Allergies (list, one per line; empty "Not recorded", never "No allergies"); Conditions (same); Medicines (same, typed text); Emergency contact (name, relationship, phone as text, main button "Call <name>"); for editors "Edit card" (outlined; not in Calm); footer `disclaimer.footer`. No card yet: "No emergency card yet" with the main "Add emergency card" for editors (Standard) and nothing for others; Calm: "No emergency card yet. Ask <owner or caregiver> or switch to Standard to add one."

| Width | Layout |
|---|---|
| 360 | One column in the mobile order; headings `type.title`; the "Call" button full width, 64 px, follows the contact block (not pinned: web pages scroll as documents; at 200% zoom it is one scroll away; the contact block comes before "Edit card" and the footer) |
| 768 | One 44rem column; sections with a heading each and a thin `color.outlineVariant` divider (decorative) |
| 1280 | Two columns inside 64rem: left column header, Blood group, Allergies; right column Conditions, Medicines, Emergency contact with the "Call" button. DOM order is the mobile order (Blood group, Allergies, Conditions, Medicines, Contact), so a screen reader hears blood group and allergies first; the grid places the first two in the left column and the rest in the right. "Edit card" and the footer span below. The card must still be readable "without explanation" by a doctor (STORY-051 edge): big plain sections, no icons without words |

"Call <name>": on web this is a `tel:` link styled as the main button, text "Call <name>" (icon `call`). On a laptop with no calling app the browser may ask which app to use or do nothing; the number is therefore always shown as selectable text next to the button, in `type.title`, and a line under it: "If your computer cannot make calls, use the number above." (`w.emergency.noCall`; replaces mobile's "This phone cannot make calls. The number is: <number>"). The number is text, never an image.
Allergies are not drawn in red; the heading words carry the meaning.

### EC-3 Edit emergency card (Standard, editors only)
Fields: "Blood group" (a `select` with A+, A-, B+, B-, AB+, AB-, O+, O-, Unknown; no typing), "Allergies" (add one at a time with "Add allergy"; each item has a "Remove" button; removal shows an undo snackbar, W-4), "Conditions" (same), "Medicines" (same, with the hint "Type each medicine on its own line"), "Emergency contact name", "Relationship", "Phone number" (`type="tel"`, `autocomplete="tel"`, message "Enter a phone number"). All fields may be empty. Main "Save". Needs a connection (it always does on web). Save failure keeps typed values: "We could not save. Try again."; nothing half-saved. Leaving with unsaved text: the page keeps the draft in memory for the session and does not show "are you sure?"; if the tab is closed it is lost (nothing is stored; the browser's own leave-page prompt is armed only while there are unsaved edits).

| Width | Layout |
|---|---|
| 360 | One column, 56 px inputs; each repeating list item is a row with the text input and a "Remove" button (48 px) beside or under it |
| 768 | 38rem column |
| 1280 | 38rem form on the left; on the right a card with the C7 explanation text (see EC-4), so a first-time editor reads it while typing. Same words as EC-4 |

### EC-4 About the emergency card (C7, shown before the first save by that person)
Body from CONSENT.md C7 (verbatim as mobile): "This card shows your blood group, allergies, conditions, medicines and one contact person. Your own card, and the cards of people you look after, are saved on your phone so they work without internet. Anyone holding your unlocked phone may be able to open them. The saved copy is locked, and the app removes it when you sign out. The contact person is someone you choose. Please tell them you have added their name and number." On web the three sentences about the phone are not true as written (from "Your own card" to "when you sign out"). Web variant (needs compliance-reviewer's approval, `w.emergency.about.body`): "This card shows your blood group, allergies, conditions, medicines and one contact person. Anyone who is signed in to this family can open it. It is kept online, not in this browser. The contact person is someone you choose. Please tell them you have added their name and number." Tick row "I have told them" (unticked); main "Save"; text "Skip for now" (skips the contact fields). Editing for another person: the first word becomes the person's name and the tick reads "<Asha> knows I added this contact" (wording pending compliance, mobile D3). EC-4 is a page at 360 and 768, and the 1280 right-hand card shows the same text plus the tick, so it is not a separate screen at 1280.

## Keyboard flow and focus order
- EC-1: h1, rows in order. EC-2: h1 (focus on arrival), "Call <name>" is NOT the first Tab stop: the reading order is blood group, allergies, conditions, medicines, contact, then "Call", "Edit card". Reason: the order matches what is read; the contact section is near the end of the page and a keyboard user reaches "Call" by Tab once past the (non-focusable) sections. A skip link "Skip to the call button" (`w.emergency.skipToCall`) is the first stop inside main for this one page, because the call is the urgent action. It is visible on focus.
- EC-3: fields in order; "Add allergy" adds a row and moves focus to the new input; "Remove" returns focus to the previous item's input or to "Add allergy" if it was the only one. Errors: summary at the top with links, per W-3 and `family-setup.md`.
- Focus ring and sizes: tokens section 6; targets 48 px (Call 64 px).

## States (all six)

| State | Behaviour |
|---|---|
| Empty | EC-2 "No emergency card yet" as above. Empty fields: "Not recorded". The mobile line "Not available offline yet" is not used on web |
| Loading | Header at once; fields show "Loading..." text (static); nothing is drawn from a saved copy (none exists) |
| Error | Load failure: `common.loadFailed` with "Try again". Never partial data: if any section fails the whole card says "We could not load this card." with "Try again" (a half-card could hide an allergy) |
| Offline | Banner `w.common.offlineBanner`. If the card is already on screen it stays (in memory). A new visit or a reload offline cannot show it; the page states plainly: "The emergency card needs a connection on the web. The Android app keeps it on the phone." (`w.emergency.offline`). The second sentence is shown only once the Android saved copy is on `main` (see `slice5-6-addendum.md` S5-B3); from then on both sentences are always shown, because the web cannot know which phone the person has. Editing: "Needs a connection to save" with typed text kept |
| Locked | Not applicable (no web app lock; calm-mode.md W-5). No lock-screen access (not in the MVP) |
| No permission | Every role views any card read-only. "Edit card" for Owner and Caregiver (any person) and Member (own person); Viewer and Member-on-another-person have no Edit control (not rendered). Calm: no edit control for anyone |

S5-B3 build details (keys, test ids, OD-023 sizes: "Call" and the Home button are 56 px in Standard, 64 px in Calm) are in `docs/design/reviews/s5-b3-emergency-offline.md` (design sign-off, 21 Dec 2026).

## Calm Mode on web
Home has a large "Emergency card" button. The card is read-only, in one column at every width, at `type.calm.*` sizes; "Call" 64 px. Level 2.

## Zoom, motion, print
- 200% zoom: single column; sections stack; "Call" follows the contact block; no clipped text.
- Reduced motion: no transitions; adding or removing a list row is instant.
- Print: the browser's print of EC-2 uses the global print rules (black on white, no navigation); it is not a designed deliverable (the visit summary is).

## Open points
- DISCOVERY_SUMMARY D7 (managed-profile card offline) and offline scope: Android only; the web is online only either way.
- D1 to D3 as mobile; web adds the C7 variant text for compliance-reviewer (above).
