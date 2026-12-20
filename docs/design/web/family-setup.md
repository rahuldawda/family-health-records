# Web flow: family setup (your details, people, roles, leaving)

Owner: web-designer. Status: DRAFT for design-manager review, slice 0; updated for slice 3 on 20 Dec 2026 (FS-1, FS-2, FS-4, FS-6). Date: 19 Dec 2026.
Starting point: `docs/design/mobile/family-setup.md` (FS-1 to FS-9; copy and keys `m.family.*` unchanged). Names: `docs/design/NAVIGATION.md`. Web-wide rules: `docs/design/web/calm-mode.md`. Web-only strings: `w.family.*`.
Stories: STORY-056, STORY-064 (AC-4 and AC-6 have web tests; AC-5 capacity), STORY-065, STORY-062, STORY-068 (AC-10 web), STORY-069, STORY-092, STORY-100, STORY-058 to STORY-061.

Desktop adds room: lists become tables at 768 and up; forms keep one column and a 38rem width. No new function.

## Screens and layout

### FS-1 About you (setup, after consent)
Collects only the name and the date of birth; no other field (no sex, no relationship) is shown or sent (STORY-100 AC1, AC4). Fields: "Your name" (prefilled from Google, editable, `autocomplete="name"`; empty if Google gave none), "Date of birth". Date entry on web is three text boxes labelled "Day", "Month", "Year" (numeric keypad on touch, `inputmode="numeric"`, 2, 2 and 4 characters, in one `fieldset` with legend "Date of birth", hint "For example 12 3 1954"), not a calendar widget and not the browser's native date input. Reason: a person of 70 types a date they know; native date inputs differ by browser and are hard to use with a keyboard or screen reader. This is my design choice; I did not test it with users. A date picker button is not offered (desktop adds room, not features). Errors: "Enter a day from 1 to 31", "Enter a month from 1 to 12", "Enter a year", and a date in the future: "Date of birth cannot be in the future". Under 18 (STORY-100 AC8, AC9; CONSENT.md 4.2): the server has already deleted the account and the sign-in when "Continue" is pressed, so there is nothing to sign out of. The page shows the refusal "You need to be 18 to have your own sign-in. Ask a parent to add you." (focus on the heading, text in a `role="alert"` region) with one button "OK" (same key and words as mobile, `m.family.about.under18.ok`; as SI-6, "OK" then SI-1), and clears the browser session; the button goes to SI-1. No date of birth, age or name stays on the page or in the address. Being 18 is reckoned on today's date in India (Asia/Kolkata): the 18th birthday counts from that day, not from the UTC date (S3-Q2). The date the person typed is checked in the page for format only (day, month, year, real date, not in the future); the age decision is the server's. After a handover (STORY-065, STORY-100 AC11, S3-Q3) the claimed profile's saved name and date of birth are shown filled in, with the mobile line "These are the details your family saved. Check them and fix anything that is wrong." (`m.family.about.handover.hint`), and the person confirms or corrects them; the same under-18 rule applies to what is saved. Save failure: typed values kept, banner "We could not save. Try again."; offline: "Continue" disabled with the reason "Needs a connection". Standard scale (OD-023): 56 px inputs and button, `type.body` 18 px; no look is chosen yet. Main "Continue" is `aria-disabled` with the reason line "Add your date of birth" (or "Name is needed" when the name is cleared; STORY-100 AC2). While saving it shows "Saving..." and is `aria-disabled`.

| Width | Layout |
|---|---|
| 360 | One column, label above each field (always visible, never placeholder only), 56 px inputs; Day and Month 4rem wide, Year 6rem wide on one row; "Continue" full width |
| 768 | 38rem column, "Continue" auto width (min 12rem), left aligned under the fields |
| 1280 | 38rem column on the left; on the right a card "Why we ask": "Your date of birth is used to show your age to a doctor." (mobile reason line text; no new copy beyond it) |

### FS-2 Family (More, Family; standard mode only)
Regions as mobile: People list (own first, "(you)"; name, age, chip "Has a sign-in" or "No phone"; there is no consent column or chip: a profile and its consent are created together, so a profile without consent cannot exist (A1, CONSENT.md 4.1), and a child waiting for approval shows the chip "Waiting for the owner to approve" to its creator and the owner only), owner rows ("Invite someone", "People and roles", "Leave requests <n>"), others' row "Leave the family", main "Add a person" (Owner and Caregiver only).

| Width | Layout |
|---|---|
| 360 | List rows 72 px (name, age, chips wrap under the name); owner rows as 56 px link rows; "Add a person" extended button fixed bottom right |
| 768 | People as a table (`th scope="col"`: Name, Age, Sign-in). The name cell is the link to FS-5; chips are text plus icon in the cells; owner rows become a row of three outlined buttons above the table; "Add a person" is a filled button in the page heading row |
| 1280 | Same table in 56rem, owner actions in a column on the right ("Invite someone", "People and roles", "Leave requests <n>") as a list of links; "Add a person" in the heading row. Reading order: h1, "Add a person", table, owner actions |

### FS-3 Add a person, FS-4 You are adding a child, FS-6 Record agreement
One column forms, 38rem at 768 and up. Fields: "Name" (error "Name is needed"), "Date of birth" (three boxes as FS-1; required, STORY-092 AC-4), "Relationship to you" (a `select` with Parent, Spouse or partner, Child, Sibling, Grandparent, Other). Main "Save" `aria-disabled` with the reasons "Add a name first" and "Add a date of birth". FS-4 (child; copy, keys and order as mobile FS-4). Only the owner or a caregiver can add a child (A3): a member or viewer never sees "Add a person", and a stale link to FS-3, FS-4 or FS-6 shows "Only the owner or a caregiver can add a person" with "Back". Text: every entry of `parental-2ce4c48d` in file order (`consent.parental.*`: title, body, promise, withdraw, grievance), then two unticked rows "I am the parent or legal guardian" and "I agree"; "I agree" `aria-disabled` until both are ticked, reason "Tick both boxes to continue"; "Cancel" (nothing saved). If the adult is not the parent or guardian they press "Cancel" and the page says "Ask <child>'s parent or guardian to add them." (`consent.parental.notParent`) with "OK". A caregiver's child is saved but waiting: the chip and banner "Waiting for the owner to approve" show to the creator and the owner only, and no other member can see the profile, in the list or by address. The owner's own child needs no approval. Approval: the owner selects the child's name in the Family list (the row with the chip), which opens a dialog with the content of the mobile approval sheet (name, age, who added it; main "Approve", secondary "Decline"). "Decline" deletes the profile and its parental consent and keeps nothing about the child (S3-Q1; STORY-092 AC9), after the mobile confirm dialog, word for word: "Decline and delete? <Name>'s profile and the parent's agreement will be deleted. Nothing is kept. This cannot be undone." with "Decline and delete" and "Cancel" (first focus "Cancel"). Then the snackbar "Declined. Nothing was kept." with no Undo. What the creator sees afterwards is pending (design review B2). FS-6 (copy, keys and order as mobile FS-6): title "<Name>'s agreement"; "Read this to <name>" (`consent.managed.title`) opens a reading view of `managed-985a8bdb`, every entry from intro to grievance in file order, in the Standard scale (`type.body` 18 px; OD-023), with a "Back to <name>'s agreement" link. Then two checkboxes with the exact file strings, in this order: "<Name> can understand this and decide for themselves" (`consent.managed.capacity`) and "<Name> understood and agreed to all of this" (`consent.managed.agreed`); then the required radio group "How did <Name> agree?", with "They told me, out loud" (oral) and "They signed a paper form" (signed form), none chosen at first; then "Save". There is no witness field: the record has no place for it and the request may carry nothing else (STORY-064 AC1, AC10). There is no form photo in slice 3. "Save" stays `aria-disabled` until both boxes are ticked and a method is chosen; the reason line names the first thing missing: "Tick both boxes to continue" (`consent.managed.reason`), then "Choose how they agreed". If the capacity box is not ticked nothing is sent and nothing is saved; the message on leaving is pending (design review B1). The method is only ever oral or signed form; there is no "I agree" button for the person, because a button press by the caregiver is not the person's agreement. The profile and its consent are saved in one call; if that fails: "Nothing was saved. Try again." At 1280 the right side holds a card with the helper note ("This person does not need a phone. You can hand their reports over later.") instead of a line under the form.

### FS-5 Person page (title = the person's name)
Header: name, age, relationship, chip. Rows with icon and words: "Reports", "Emergency card", "Visit summary", "Medicines" (pending spec), "Edit details" (only if allowed), "Invite <name> to join" (owner and a person with no sign-in). Main button "Show Doctor".

| Width | Layout |
|---|---|
| 360 | Header, filled "Show Doctor", then 56 px rows |
| 768 | Header and "Show Doctor" in one row (button right); rows as a 2-column grid of link cards (each a 72 px row with icon and word) |
| 1280 | Header row; below it the link cards in a 3-column grid. For a child waiting for the owner's approval, the banner "Waiting for the owner to approve" spans the top (creator and owner only) |

### FS-7 People and roles (owner)
List of members with sign-ins: name and Role. Tap opens the role sheet; on web: a dialog "Role for <name>" with three radio options (Caregiver, Member, Viewer; Owner is not offered until ownership transfer is decided, DISCOVERY_SUMMARY D10) and one-line meanings (the mobile "applies at once" rule stays: choosing a radio saves at once, a snackbar "Asha is now a Caregiver. Undo" appears, W-4). Below: outlined error-style "Remove from family". The confirm dialog (text identical to mobile) is the one place web asks "are you sure?" (data moves for good; NAVIGATION rule 3). Owner row has no controls. At 768 and up the list is a table (Name, Role, a "Change role" button per row, with the name in the accessible label: "Change role for Asha").

### FS-8 Leave requests (owner) and FS-9 Leave the family
FS-8: list "<Name> asks to leave" with date; a request opens a dialog listing exactly what goes and what stays; main "Approve", secondary "Decline"; Approve asks "Approve and move? This cannot be undone." Decline: snackbar "Declined. Undo". Empty: "No leave requests". FS-9: lists "What goes with you" and "What stays", the line "You will start a new family of your own" (pending B-Q6), main "Ask to leave"; then "Waiting for the owner" with "Cancel request"; owner sees "The owner can't leave the family" with Back. At 768 and up the two lists ("What goes with you", "What stays") sit side by side as two cards; at 360 stacked. Counts are plain sentences, never a chart.

## Keyboard flow and focus order
- Forms: h1, first field, next fields in order, reason line (read through `aria-describedby`), main button. On a validation error, focus moves to an error summary at the top of the form (`role="alert"`, links to each field, error text names the field: "Name is needed"); each field also shows its error beside it.
- Date boxes: Tab moves Day, Month, Year; typing two digits in Day or Month does not auto-jump (auto-advance is a trap for screen-reader users).
- Tables: Tab moves between the links and buttons in the cells, in row order; no roving focus or arrow-key grid (a data table, not a grid widget).
- Dialogs: W-3. First focus in the remove dialog and in the "Decline and delete?" dialog is "Cancel".
- FS-6: h1, "Read this to <name>", the capacity checkbox, the agreed checkbox, the method radio group (one Tab stop), reason line, "Save".
- Focus ring and sizes: tokens section 6; W-3.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | FS-2 with only yourself: "Only you are here so far" and, for owner or caregiver, "Add a person". FS-7 with no other members: "No other members". FS-8: "No leave requests". New person page: Reports row says "No reports yet" |
| Loading | "Loading family..." in place of the list (static under reduced motion). Save buttons show "Saving..." and are `aria-disabled` |
| Error | Save fails: typed data kept, banner "We could not save. Try again." Transactional moves (approve, handover) failing: "Nothing was changed. Try again." |
| Offline | Banner `w.common.offlineBanner`. The list that is already on screen stays; every add, change, remove, approve and leave control is disabled with "Needs a connection". A reload offline shows the browser's error page (nothing is stored) |
| Locked | Not applicable on web (no app lock; calm-mode.md W-5). Setup screens FS-1 are before any lock anyway |
| No permission | Same matrix as mobile, controls hidden not greyed: Owner all; Caregiver: Family list, Add a person, Edit details for any person; no Invite, People and roles, Leave requests, Remove; Member: list, Edit details for own person, Leave the family; Viewer: list, Leave the family. A stale URL to an owner screen: "Only the owner can do this" with Back |

## Calm Mode on web
Only FS-1, FS-9 (via Settings) and the "Waiting for the owner to approve" banner exist in Calm Mode; FS-1 comes before a look is chosen, so it uses the STANDARD scale (56 px buttons, 56 px inputs and date boxes; owner decision of 20 Dec 2026, option B); it uses `type.calm.*`, 64 px buttons and date boxes 64 px high only when Calm has already been chosen. A caregiver who needs "Add a person" switches to Standard (Settings, How the app looks). Every slice 3 screen is Standard until a look is chosen (OD-023).

## Zoom, motion
200% zoom: forms are one column already; tables at 768 and up become the 360 list layout below 768 px viewport (at 200% of a 1280 window), as `<table>` rendered as stacked rows with the header cell text repeated in front of each value (`data-label` pattern, real table semantics kept with CSS `display` only when it does not break the accessibility tree; react-developer to verify with a screen reader, otherwise render two components). Reduced motion: dialogs open without a transition.

## Open points
- OD-009 and OD-010 decided (children, managed adults, ownership transfer). Web adds: the date-entry choice above (three boxes) is mine; design-manager to approve.
