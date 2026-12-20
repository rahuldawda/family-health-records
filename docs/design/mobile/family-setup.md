# Flow: family setup (your details, people, roles, leaving)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.family.*`.

Purpose: a new person confirms who they are; the owner and caregivers add people who have no phone; the owner manages roles; a person can ask to leave.

Stories: STORY-056 (accounts, people, memberships), STORY-064 (add a managed person), STORY-065 (handover; invite is in `sign-in-and-invites.md`), STORY-062 (owner-only actions), STORY-068 (leave with approval), STORY-069 (owner removes a member), STORY-092 (parental consent under 18), STORY-058 to STORY-061 (what each role sees).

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
Fields (label above, 56 dp, tokens section 10): "Your name" (prefilled from Google, editable), "Date of birth" (typed entry is the default view, the calendar the alternative; a person of 70 can type 12 3 1954). Sex is not asked (visit-summary identifiers are pending Q15 in STORY-031; if the owner wants it: optional "Sex" with "Prefer not to say"). Main "Continue", disabled with a reason line until both fields are filled ("Add your date of birth"). Date of birth is needed for age in Doctor Mode. Under-18 here is not possible for an account (no accounts under 18, CONSENT.md 3.2): if the date is under 18 the screen says "You need to be 18 to have your own sign-in. Ask a parent to add you." and offers sign-out.
Keys `m.family.about.title|name|dob|cta|under18`.

### FS-2 Family (More, Family; standard only)
Regions: (1) list "People" (every person in the family, own first marked "(you)"; row: name, age, and a chip "Has a sign-in" or "No phone" for managed people; a chip "Consent not recorded" in `status.unverified` style for a managed adult without recorded agreement, see FS-6); row opens FS-5. (2) Owner only: rows "Invite someone" (SI-7), "People and roles" (FS-7), "Leave requests <n>" (FS-8). (3) Others: row "Leave the family" (FS-9). (4) Main action at the bottom: extended button "Add a person", shown for Owner and Caregiver only.
Keys `m.family.list.*`.

### FS-3 Add a person (STORY-064; owner and caregiver)
Fields: "Name" (required; error "Name is needed"), "Date of birth" (required: the age question cannot be skipped, STORY-092 AC-4), "Relationship to you" (list: Parent, Spouse or partner, Child, Sibling, Grandparent, Other). Note under the form: "This person does not need a phone. You can hand their reports over later." Main "Save" (disabled with reason "Add a name first" / "Add a date of birth"). If under 18 on save, go to FS-4 before anything is saved. For an adult: show FS-6 right after Save (agreement recording) before the first report can be added.
Keys `m.family.add.*`.

### FS-4 You are adding a child (C10, verbatim; STORY-092)
Body: "Under Indian law, a parent or legal guardian must agree before a child's health information is kept. By continuing you confirm: I am <child>'s parent or legal guardian. I agree that <child>'s papers and results are kept here and are visible to everyone in this family group, as explained earlier. We will not show ads or follow what a child does in this app." Two unticked rows "I am the parent or legal guardian" and "I agree". Main "I agree" disabled until both ticked, reason line "Tick both boxes to continue". Secondary text "Cancel" (nothing saved). Under OD-009 (decided 19 Dec 2026) a child profile also needs the owner's approval: after "I agree" by a Caregiver or Member the person shows "Waiting for the owner to approve" (no reports can be added until the owner taps "Approve" in Family, undo available for Decline). When the owner adds the child, approval is implied. The two ticks on this screen are the only parent question (the earlier question is dropped). If the person is not the parent or guardian they press "Cancel" and the screen says "Ask <child>'s parent or guardian to add them." with "OK". The consent method (self-declaration plus owner approval) is OD-009, decided 19 Dec 2026; screen copy says only what C10 says.

### FS-5 Person page (title = person's name)
Regions: header (name, age, relationship, chip "Has a sign-in" or "No phone"); main button "Show Doctor"; rows with icon and words: "Reports" (opens DF-1 filtered to this person), "Emergency card" (EC-2), "Visit summary" (VS-1), "Medicines" (pending spec), "Edit details" (only if the matrix allows: owner and caregiver any person; Member own person); owner and managed person with no sign-in: row "Invite <name> to join" (SI-7 with this person preselected, STORY-065). Under-18 person with no recorded parental consent: banner "Consent needed before you add reports" (documents for them are blocked server-side, STORY-092 AC-3).
Deleting a managed person: no control (not in the PRD, open Q8).

### FS-6 Record agreement (managed adult; OD-009, decided 19 Dec 2026)
Working design for CONSENT.md section 4 option A, with B as an addition: the caregiver reads the earlier consent screens to the person (button "Read the screens to <name>" opens CN-1 to CN-4 in large type for reading aloud), then ticks "<Name> understood and agreed" and optionally adds who witnessed. Main "Save". The record shows "<Name> agreed on 19 Dec 2026, told by <you>". Option B (printed form, signature or thumbprint, photographed) is not designed until the owner chooses. Until recorded, the person's chip says "Consent not recorded" and the caregiver must tick "I know consent is not recorded" before saving a report (the gap is visible, not blocked, CONSENT.md 4).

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
Only FS-1, FS-9 (via Settings) and the "consent pending" banner exist in Calm Mode (STORY-064, STORY-066, STORY-068 edge cases: managed people, invites and roles are not in Calm tabs). FS-1 comes before a look is chosen (after SI-2 and consent), so it uses Standard sizes (56 dp buttons); it uses `type.calm.*` and 64 dp buttons only when Calm has already been chosen (owner decision, 20 Dec 2026, option B). A caregiver in Calm Mode who needs "Add a person" switches to Standard (Settings, How the app looks).

## Accessibility
Every field has a visible label above it and a TalkBack label; error text names the field ("Name is needed"). Date entry works by typing, the calendar is optional. Role pickers are radio groups (one focus stop, arrow through options). Counts and consequences are plain sentences, not tables. Focus order: header, fields, reason line, main button. Dialogs trap focus, return it to the opener, and announce their title. 200% font: forms scroll, main button pinned.

## Decisions
- OD-009 (decided 19 Dec 2026): no accounts under 18; child profiles by a Caregiver or Member with parent attestation and owner approval (FS-4); managed adults need their recorded consent (FS-6); relatives only until an Indian privacy lawyer reviews.
- OD-010 (decided 19 Dec 2026): the owner transfers ownership first (FS-10).
- Team-lead positions, not owner decisions: who edits person details (B-Q8: owner and caregiver any person, Member own person); a leaver starts a new family and managed people stay (B-Q6, B-Q15); the optional Sex field (Q15).
