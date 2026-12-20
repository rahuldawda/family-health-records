# Flow: family setup (your details, people, roles, leaving)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0; updated for slice 3 on 20 Dec 2026 (FS-1, FS-2, FS-4, FS-6). Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.family.*`.

Purpose: a new person confirms who they are; the owner and caregivers add people who have no phone; the owner manages roles; a person can ask to leave.

Stories: STORY-056 (accounts, people, memberships), STORY-064 (add a managed person), STORY-065 (handover; invite is in `sign-in-and-invites.md`), STORY-062 (owner-only actions), STORY-068 (leave with approval), STORY-069 (owner removes a member), STORY-092 (parental consent under 18), STORY-100 (About you and the under-18 age gate), STORY-058 to STORY-061 (what each role sees).

## Screens

| ID | Title | One main action |
|---|---|---|
| FS-1 | About you | Continue |
| FS-2 | Family | Add a person (owner, caregiver) / none for Member and Viewer |
| FS-3 | Add a person | Save |
| FS-4 | You are adding a child | I agree |
| FS-5 | Person page | Show Doctor |
| FS-6 | Record agreement | Save |
| FS-7 | People and roles | none (each row opens a role sheet) |
| FS-8 | Leave requests | none (each request opens a decision sheet) |
| FS-9 | Leave the family | Ask to leave |
| FS-10 | Transfer ownership | Transfer ownership |

### FS-1 About you (setup step after consent)
Slice 3 (STORY-100, S3-Q2, S3-Q3, S3-Q4; CONSENT.md 4.2). This screen is the age gate: until a date of birth of 18 or more is saved, the account sees no family data.
Collect only two things: "Your name" (prefilled from Google, editable) and "Date of birth" (label above, 56 dp, tokens section 10; typed entry is the default view, the calendar the alternative; a person of 70 can type 12 3 1954). Nothing else is asked: no sex, no other field (S3-Q4; if visit-summary identifiers are wanted later, that needs a new decision first). Main "Continue", disabled with a reason line until both fields are filled ("Add your date of birth"). Date of birth is needed for age in Doctor Mode.
- **Which day counts (S3-Q2).** Whether you are 18 is worked out on today's date in India (Asia/Kolkata), by the server, not by the phone. The screen does not do the sum itself; it shows what the server answers. A person born on a given day is 18 from the start of that day in India.
- **After a handover (S3-Q3, STORY-065 AC8).** The profile the person claims already has a name and a date of birth. FS-1 shows them filled in, with the line "These are the details your family saved. Check them and fix anything that is wrong." The person confirms or corrects them; the same age rule applies to what they confirm. FS-1 is not skipped.
- **Under 18.** The server has already deleted the new account and its sign-in by the time the app hears the result, and keeps nothing about the person. The app shows the refusal "You need to be 18 to have your own sign-in. Ask a parent to add you." with one button "OK". Tapping OK goes straight back to sign-in (SI-1). There is no "Sign out" button, because there is nothing left to sign out of. Nothing typed is kept on the phone. The screen does not say what age the person is.
- Loading: button says "Checking..." and is not tappable. Error: "We could not save. Try again." with the typed values kept; if the server cannot be reached the person is not let through (no family data shows until the server accepts the date). Offline: "Needs a connection", button disabled.
- Standard sizes (OD-023): this screen comes before a look is chosen.
Keys `m.family.about.title|name|dob|cta|under18|under18.ok|handover.hint`.

### FS-2 Family (More, Family; standard only)
Regions: (1) list "People" (every person in the family, own first marked "(you)"; row: name, age, and a chip "Has a sign-in" or "No phone" for managed people); row opens FS-5. A person who has no consent recorded is never in this list for others: the profile and its consent are created together (FS-6, FS-4). A child waiting for the owner's approval shows only to the person who added it and the owner, with a chip "Waiting for approval" (FS-4). (2) Owner only: rows "Invite someone" (SI-7), "People and roles" (FS-7), "Leave requests <n>" (FS-8). (3) Others: row "Leave the family" (FS-9). (4) Main action at the bottom: extended button "Add a person", shown for Owner and Caregiver only (a Member and a Viewer never see it, A3).
Keys `m.family.list.*`.

### FS-3 Add a person (STORY-064; owner and caregiver)
Fields: "Name" (required; error "Name is needed"), "Date of birth" (required: the age question cannot be skipped, STORY-092 AC-4), "Relationship to you" (list: Parent, Spouse or partner, Child, Sibling, Grandparent, Other). Note under the form: "This person does not need a phone. You can hand their reports over later." Main "Save" (disabled with reason "Add a name first" / "Add a date of birth"). If under 18 on save, go to FS-4 before anything is saved. For an adult: show FS-6 right after Save (agreement recording) before the first report can be added.
Keys `m.family.add.*`.

### FS-4 You are adding a child (C10, verbatim; STORY-092)
Body: "Under Indian law, a parent or legal guardian must agree before a child's health information is kept. By continuing you confirm: I am <child>'s parent or legal guardian. I agree that <child>'s papers and results are kept here and are visible to everyone in this family group, as explained earlier. We will not show ads or follow what a child does in this app." Two unticked rows "I am the parent or legal guardian" and "I agree". Main "I agree" disabled until both ticked, reason line "Tick both boxes to continue". Secondary text "Cancel" (nothing saved). Who can add a child (A3, STORY-064): only the owner or a caregiver. A Member and a Viewer never see "Add a person", so they never reach this screen. Under OD-009 (decided 19 Dec 2026) a child profile also needs the owner's approval: after "I agree" by a Caregiver the person shows "Waiting for the owner to approve" (no reports can be added until the owner taps "Approve" in Family). While it waits, the child is visible only to the person who added it and the owner; no one else in the family sees it. When the owner adds the child, approval is implied.
Owner's approval sheet (Family, row "<Name> is waiting for approval"): the child's name and age, who added it, main "Approve", secondary "Decline". Decline (S3-Q1, STORY-092 AC9) deletes the profile and its parental consent for good and keeps nothing about the child, so it needs a confirm dialog: "Decline and delete? <Name>'s profile and the parent's agreement will be deleted. Nothing is kept. This cannot be undone." with "Decline and delete" and "Cancel" (first focus Cancel). After: snackbar "Declined. Nothing was kept." (no Undo: the data is gone). The person who added the child sees the profile disappear and, on next open, the line "The owner did not approve <Name>'s profile. It was deleted." Keys `m.family.child.approve|decline|declineConfirm|declined|waiting`. The two ticks on this screen are the only parent question (the earlier question is dropped). If the person is not the parent or guardian they press "Cancel" and the screen says "Ask <child>'s parent or guardian to add them." with "OK". The consent method (self-declaration plus owner approval) is OD-009, decided 19 Dec 2026; screen copy says only what C10 says.

### FS-5 Person page (title = person's name)
Regions: header (name, age, relationship, chip "Has a sign-in" or "No phone"); main button "Show Doctor"; rows with icon and words: "Reports" (opens DF-1 filtered to this person), "Emergency card" (EC-2), "Visit summary" (VS-1), "Medicines" (pending spec), "Edit details" (only if the matrix allows: owner and caregiver any person; Member own person); owner and managed person with no sign-in: row "Invite <name> to join" (SI-7 with this person preselected, STORY-065). A child waiting for the owner's approval: banner "Waiting for the owner to approve" (documents for them are blocked server-side, STORY-092 AC-3).
Deleting a managed person: no control (not in the PRD, open Q8).

### FS-6 Record agreement (managed adult; OD-009; CONSENT.md 4.1, slice 3)
Shown right after FS-3 for an adult, before anything is saved. The profile and the person's consent are created together in one step: if the agreement is not recorded, no profile is created. So a profile with "consent not recorded" can no longer exist, and the earlier chip "Consent not recorded" and tick "I know consent is not recorded" are removed from the design.
Regions: (1) title "<Name>'s agreement". (2) Button "Read this to <name>" opens the consent text `managed-985a8bdb` (`docs/compliance/consent-texts/managed-985a8bdb.md`, keys `consent.managed.*`) in large type for reading aloud, in a language the person understands. (3) "How did <Name> agree?" two radio rows: "They told me, out loud" and "They signed a paper form". There is no button-press method: tapping Save is not the person's agreement. An optional "Add a photo of the signed form" appears under the second row. (4) Unticked row "<Name> can understand this and decide for themselves". (5) Main "Save", disabled until a method is chosen and the capacity box is ticked, with the reason line "Choose how they agreed" or "Tick the box to continue".
If the capacity box is not ticked, nothing is saved. Leaving the screen shows: "Nothing was saved. <Name> needs to be able to decide for themselves. Ask the owner what to do." (the app does not decide this case; it is for counsel). Offer "OK" only.
After Save the record reads "<Name> agreed on 20 Dec 2026, told by <you>". Withdrawal is not in this slice (CONSENT.md 4.1, until STORY-088).
States: Saving "Saving..."; error "Nothing was saved. Try again." (no half-made profile); offline "Needs a connection".
Keys `m.family.agree.title|read|method.oral|method.form|photo|capacity|cta|reason|notSaved`. Standard sizes (OD-023).

### FS-7 People and roles (owner)
List of members with sign-ins: name, Role. Tap opens a sheet "Role for <name>" with three roles: Caregiver, Member, Viewer (radio; Owner is not offered here; ownership moves only through FS-10 (OD-010, decided 19 Dec 2026)) and the one-line meaning; picking one applies at once with snackbar "Asha is now a Caregiver. Undo". Below: outlined button "Remove from family" in error style. Removal is irreversible for the person's local copy, so it needs an explicit confirm dialog: "Remove <name>? Their own reports go with them, as if they had left. Reports they added for others stay. This cannot be undone." with "Remove" and "Cancel". The owner row has no controls. (STORY-069, treatment of data pending B-Q15.)

### FS-8 Leave requests (owner)
List "<Name> asks to leave" with date. A request opens a sheet listing exactly what goes and what stays (STORY-068 AC-10): "Goes with <name>: <n> reports and their test results, medicines, insurance and emergency card. Stays here: <n> reports <name> added for others." Main "Approve" and secondary "Decline". Approve is explicit-confirm (data moves out for good): "Approve and move? This cannot be undone." Decline: snackbar "Declined. Undo". Empty: "No leave requests".

### FS-9 Leave the family (Caregiver, Member, Viewer; Calm Settings too)
Regions: plain list "What goes with you" and "What stays" (same numbers as FS-8, computed on the phone from the server counts), "You will start a new family of your own" (pending B-Q6), main "Ask to leave". After sending: screen state "Waiting for the owner" with "Cancel request" (so the action is undoable until approved) and the person can keep using the app. Owner opening this screen: "You are the owner. Transfer ownership first." with the button "Transfer ownership" (FS-10; OD-010, decided 19 Dec 2026). Declined: banner "Your request was declined."

### FS-10 Transfer ownership (Owner only; OD-010, decided 19 Dec 2026; placement-level spec, full spec in the slice with STORY-062)
Entry: Family, People and roles, row "Transfer ownership" (icon swap_horiz), and from the leave and delete screens. Regions: list of members who have a sign-in (radio rows, name and current Role); body "<Name> will become the Owner. You will become a Caregiver. This gives <Name> control of the whole family."; main button "Transfer ownership" (disabled until one is chosen, reason line "Choose a person first"). Irreversible by the new owner's choice only, so it needs an explicit confirm dialog: "Make <Name> the owner? Only <Name> can undo this." with "Make owner" and "Cancel" (first focus Cancel). After: banner "<Name> is now the owner." and the former owner can then leave or delete the account. States: Empty (no other member with a sign-in): "No one else can take over yet. Invite someone first." with a link to Invite someone. Loading "Transferring...". Error "Nothing was changed. Try again." Offline "Needs a connection". Locked: lock screen first. No permission: not shown to anyone but the Owner. Not in Calm Mode (switch to Standard). Activity logs "role_change". Stories to be written for this addition: the requirements-analyst.

## States (all six)

| State | Behaviour |
|---|---|
| Empty | FS-2: only yourself: "Only you are here so far" and, for owner or caregiver, the main button "Add a person". FS-7 with no other members: "No other members". FS-8: "No leave requests". New person page: Reports row says "No reports yet" |
| Loading | List skeleton rows with words "Loading family..." (static under reduced motion). Save buttons show "Saving..." |
| Error | Save fails: keep typed data, banner "We could not save. Try again." Transactional moves (approve, handover) failing leave everything unchanged: "Nothing was changed. Try again." |
| Offline | Reading the list works from cache for own person only; other people show "Available when online". Add, role change, remove, approve, leave need a connection: buttons disabled with reason line "Needs a connection" |
| Locked | Lock screen CM-6 first, then the same screen. Setup screens FS-1 happen before any lock exists |
| No permission | Owner: all. Caregiver: Family list, Add a person, Edit details for any person; no Invite, People and roles, Leave requests, Remove. Member: list, Edit details for own person, Leave the family. Viewer: list, Leave the family. Controls a role may not use are not shown (not greyed). A caregiver or member opening a stale link to an owner screen sees "Only the owner can do this" with Back |

## Calm Mode variant
Only FS-1, FS-9 (via Settings) and the "waiting for approval" banner exist in Calm Mode (STORY-064, STORY-066, STORY-068 edge cases: managed people, invites and roles are not in Calm tabs). FS-1 comes before a look is chosen (after SI-2 and consent), so it uses Standard sizes (56 dp buttons); CM-1 is not in slice 3, so every slice 3 screen in this flow (FS-1 to FS-6) is Standard: 56 dp buttons, Standard type (OD-023). `type.calm.*` and 64 dp buttons come only when a person has chosen Calm (owner decision, 20 Dec 2026, option B). A caregiver in Calm Mode who needs "Add a person" switches to Standard (Settings, How the app looks).

## Accessibility
Every field has a visible label above it and a TalkBack label; error text names the field ("Name is needed"). Date entry works by typing, the calendar is optional. Role pickers are radio groups (one focus stop, arrow through options). Counts and consequences are plain sentences, not tables. Focus order: header, fields, reason line, main button. Dialogs trap focus, return it to the opener, and announce their title. 200% font: forms scroll, main button pinned.

## Decisions
- OD-009 (decided 19 Dec 2026): no accounts under 18; child profiles by a Caregiver or Member with parent attestation and owner approval (FS-4); managed adults need their recorded consent (FS-6); relatives only until an Indian privacy lawyer reviews.
- Slice 3 (team lead, S3-Q1 to Q4, as recommended): Decline deletes the child's profile and consent; 18 is reckoned on the India date; FS-1 after a handover shows the saved details to confirm; only name and date of birth are collected. A3: only owner or caregiver adds a child.
- OD-010 (decided 19 Dec 2026): the owner transfers ownership first (FS-10).
- Team-lead positions, not owner decisions: who edits person details (B-Q8: owner and caregiver any person, Member own person); a leaver starts a new family and managed people stay (B-Q6, B-Q15); the optional Sex field (Q15).
