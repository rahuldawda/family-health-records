# Design review: slice 3 specs ("The owner sets up the family")

Reviewer: design-manager. Date: 20 Dec 2026. Branch `int/s3` at `bd51a79`; specs only, nothing is built yet.
Reviewed: mobile `ff1b9ec` and `6a5a938` (`docs/design/mobile/family-setup.md` FS-1, FS-2, FS-4, FS-6;
`docs/design/mobile/sign-in-and-invites.md` SI-5, SI-7, SI-9; `docs/design/tokens.md` 6.1 `size.target.main`), and web `d54a9fc`
(`docs/design/web/family-setup.md`, `docs/design/web/sign-in-and-invites.md`).
Checked against `.claude/rules/ui.md`, `docs/stories/TRACEABILITY.md` (S3-Q1 to Q8 decided), STORY-064, 065, 066, 092 and 100,
`docs/compliance/CONSENT.md` 4.1 and 4.2, the consent texts `managed-985a8bdb` and `parental-2ce4c48d`, OD-007, OD-009 and OD-023,
and the shared catalogue `packages/i18n/locales/en/*.json`. Sizes: everything here is Standard (OD-023).

Evidence: spec reading only. Checklist item 7 (built UI against QA screenshots) applies at the build PRs.

## Verdict: APPROVED (second pass, `int/s3` at `2ee2dd3`; 0 blocking, 0 open)

Second pass, 20 Dec 2026: a diff check of `06f6ac1..2ee2dd3` (mobile `cfb0703`, web `95a9ca2` and `420e9fa`, stories `0585d9c`),
against the decisions the team lead relayed.

| Item | Decision | Mobile | Web | Result |
| --- | --- | --- | --- | --- |
| B1 | my wording; compliance agrees | FS-6: any leave shows "Nothing was saved. <Name> was not added." with OK to Family; with the box unticked it adds "This app can add <Name> only if they can decide for themselves."; no "ask the owner" | same words and trigger | resolved |
| B2 | team lead: the creator is told nothing, nothing is stored; the dialog says so. This is the content of option A as listed below; the team lead calls it "c" | dialog line added, the "did not approve" message removed | same | resolved; STORY-092 AC9 updated |
| B3 | SI-2 line plus Android share text, `signin.invite.adultOnly`; notice only, SI-7 stays the control | SI-2 and SI-8 | SI-2, focus order includes it | resolved; STORY-066 AC7 updated |
| N1 | "Continue" | FS-3 | FS-3 | resolved; STORY-064 AC9 updated |
| N2 | consent title is the screen title | FS-4 and NAVIGATION | FS-4 h1 and `document.title` | resolved |
| N3 | "<Name> agreed on <date>. Recorded by <you>." on FS-5 | yes | yes | resolved |
| N4 | the row stays until the invite's expiry date | SI-9 | SI-9 | resolved |
| N5 | key mapping rule | NAVIGATION rule 6 | follows it | resolved |
| N6 | copy list in the commit body | n/a | `95a9ca2` body | resolved (its `w.signin.invite.adult` was superseded by `signin.invite.adultOnly` in `420e9fa`; the spec is right) |
| N7 to N9 | as recommended | N9 | N7, N8, N9 | resolved |
| N10 | checked by the mobile-designer | tokens 6.1 unchanged | n/a | resolved |

Two small mismatches I fixed in this pass: the Decline dialog placeholder is now "<Creator's first name> will not be told." on
both platforms (mobile had "<Creator>"), and the mobile SI-2 focus order now includes the 18 line, as the web one does.

All slice 3 design specs may go to build. Checklist item 7 (built UI against the QA screenshots) applies to each build PR.

The first pass is kept below as written.

### First pass: CHANGES NEEDED (3 blocking, 10 non-blocking)

The two platforms disagreed on most of the new copy and on part of FS-6. I aligned them in this commit (list at the end).
Three items need a decision from their owners, two of them with the compliance-reviewer. In the specs they are marked
`[PENDING ... B1/B2/B3]` so that nobody builds them early. Everything else in slice 3 may go to build: PR 1, PR 2 except the
invite text (B3), PR 3, PR 4 except the FS-6 leaving message (B1) and what the creator sees after Decline (B2), and PR 5.

## Walkthroughs (70-year-old first-time users, Standard sizes)

1. **Father, 70, joins by a handover invite.** SI-2, the consent screens, Google, then FS-1. His name and date of birth are already
   filled in, under the line "These are the details your family saved. Check them and fix anything that is wrong." He presses
   "Continue", sees "Saving...", then his profile. One main action per screen. Pass.
2. **New sister, 68, joins.** FS-1: name prefilled, date typed as "12 3 1954" (the hint shows how). If she clears the name, the
   reason line says "Name is needed". Pass.
3. **Owner, 70, adds Grandma, who has no phone.** Family, "Add a person", name, date of birth, relationship, "Save", then FS-6.
   "Read this to Grandma" opens the text, which he reads aloud. He ticks the two boxes, chooses "They told me, out loud" and
   presses "Save". He can do it alone on the first try. Two weak points: the FS-3 button says "Save" although nothing is saved yet
   (N1), and what he sees if he leaves FS-6 is not settled (B1).
4. **Owner adds her own 10-year-old.** FS-3, then a date under 18 leads to FS-4. She reads the parental text, ticks both boxes and
   presses "I agree". The profile is approved at once. Pass.
5. **Caregiver adds a grandchild, and the owner approves.** The child shows "Waiting for the owner to approve" to the caregiver and
   the owner only. The owner taps the row, the sheet opens, and she presses "Approve". Pass. Decline: see "FS-4 Decline" below,
   and B2.
6. **Owner invites his sister.** Invite someone, choose a role, tick "This person is 18 or older", "Create invite", "Share". Pass,
   except the shared text (B3).
7. **A 16-year-old opens an invite.** FS-1, then "Continue". The refusal says "You need to be 18 to have your own sign-in. Ask a
   parent to add you.", with one button "OK", which goes to sign-in. Later the owner sees the SI-9 row "This person could not
   join..." with the link "Add a person". Pass.

**Doctor in 30 seconds:** no Doctor Mode screen in slice 3. The FS-1 date of birth is what gives the age a doctor sees later (slice 7).

## Blocking

**B1. FS-6, mobile and web: the message when the capacity box is not ticked.**
Mobile says: "Leaving the screen shows: 'Nothing was saved. <Name> needs to be able to decide for themselves. Ask the owner what to
do.'" Web had nothing. The problems:
- (a) When the caregiver is the owner, "Ask the owner what to do" sends them to themselves.
- (b) The owner cannot do anything about it in the app either. CONSENT.md 4.1 says the case is for counsel, "not something the app
  decides". "Ask the owner" suggests the owner can decide whether someone has capacity.
- (c) "Leaving the screen" is not defined. Is it any Back press, or only after a method or a tick was set? Where does "OK" go:
  back to FS-3 with the typed values, or to Family?
- (d) It is the only point where a caregiver who gives up learns that the person was not added (see N1).

Recommendation:
- On any leave of FS-6 without saving, show "Nothing was saved. <Name> was not added." with "OK", which returns to Family.
- When the capacity box is unticked, add: "This app can add <Name> only if they can decide for themselves."
- Drop "Ask the owner what to do."

Hurts: the older owner-caregiver, who gets a dead-end instruction, and the managed adult, if a family reads the line as
permission to decide capacity for them.
Owner: mobile-designer (wording, trigger, where "OK" goes), then web-designer (copy across). The compliance-reviewer confirms the
wording (question 1 below).

**B2. FS-4 Decline, mobile and web: what the person who added the child sees afterwards.**
Mobile shows the creator, "on next open", "The owner did not approve <Name>'s profile. It was deleted." The web has no such line.
After Decline the server keeps nothing about the child (S3-Q1, STORY-092 AC9). So the name can only come from the phone's own copy.
The web has no copy (OD-007), so the two platforms cannot match as written, and it is a compliance question whether even the
phone may show the name afterwards.

Options:
- A: no message on either platform. The owner's confirm dialog adds "<Creator> will not get a message from the app."
- B: the server keeps a notice with no child data (the creator's account id and the date only): "The owner did not approve a
  child's profile you added. It was deleted." Needs a backend change and compliance approval.
- C: the mobile line from the phone's copy; nothing on web.

Recommendation: B if compliance and the backend-engineer agree; otherwise A. C splits the platforms.
Hurts: a 70-year-old caregiver whose grandchild silently disappears from the list, and who thinks the app lost it.
Owner: mobile-designer and web-designer, after the compliance-reviewer answers (question 2) and the backend-engineer (if B).

**B3. SI-7, mobile and web: "The invite text says the person must be 18 or older" has no copy and no place.**
STORY-066 AC7 and CONSENT.md 4.2 require it, and it is testable, but neither spec says which text or where. On web, "Copy link"
copies the bare link, so there is no invite text at all. The only text every invitee sees on both platforms is SI-2 "You are
invited".
Recommendation:
- Add a line on SI-2, both platforms, under the body: "This invite is for someone 18 or older."
- On Android, the share sheet text can carry the same sentence after the link.
- Give each a key.

Hurts: a teenager who would get as far as FS-1 before being refused, and the owner, who learns too late.
Owner: mobile-designer (copy, SI-2 and SI-8), web-designer (SI-2). The compliance-reviewer confirms that this meets
"The invite text says so" (question 3).

## FS-4 Decline without undo: accepted

`ui.md` prefers undo to "are you sure?". Here a confirm dialog is right:
- Decline deletes the child's profile and the parent's agreement on the server, for good (S3-Q1).
- An undo window would mean holding data the decision says to delete, or a delayed delete that can fail on a closed app.
- Doing nothing is safe: the child simply keeps waiting.
- There is a real way back: the caregiver can add the child again.

The dialog has "Cancel" as first focus on both platforms now. Suggested, not required: add "<Creator> can add <Name> again." to
the dialog once B2 is settled, so "This cannot be undone." is less alarming.

## Non-blocking

- **N1. FS-3, both: the main button "Save" saves nothing.** Under A1 nothing is written until FS-4 or FS-6. A caregiver who presses
  "Save" and then Back on FS-6 believes the person was added. Recommend "Continue". This changes the STORY-064 AC9 wording.
  Owner: requirements-analyst, then both designers. Hurts: the older caregiver.
- **N2. FS-4 title, both.** The parental text starts with `consent.parental.title` "You are adding a child's profile". NAVIGATION and
  both specs call the screen "You are adding a child". Show the consent title as the screen title and rename the screen in
  NAVIGATION. Owner: mobile-designer (NAVIGATION), with the compliance-reviewer (question 4).
- **N3. FS-6 record line, mobile.** "<Name> agreed on 20 Dec 2026, told by <you>" is wrong for a signed form, and no spec says where
  the line is shown (FS-5?). Web does not have it. Suggest "recorded by <you>" and a place. Owner: mobile-designer, then web.
- **N4. SI-9 `under_18` row, both.** How long it stays listed is not specified. Suggest: until the invite's expiry date, like an open
  invite. Owner: mobile-designer, then web.
- **N5. Key names, both.** The specs use `m.` and `w.` prefixes, but the one shared catalogue has none: `signin.*`, and later
  `family.*`. Built web SI-5 is `signin.status.again`. A web-only string whose words differ from mobile needs a catalogue key of
  its own. Mobile SI-5 must not reuse `signin.status.again`; I noted `signin.again.body` and `signin.again.wiped` in mobile SI-5.
  Write this mapping rule once in NAVIGATION. Owner: mobile-designer (NAVIGATION), react-developer and mobile developer.
- **N6. Web commit message.** The brief said the web list of new copy is in the `d54a9fc` commit message and body. That
  commit has only a subject line. I took the copy from the diff (table below). Owner: web-designer, for next time.
- **N7. FS-2 at 768 and up, web.** The table has columns Name, Age and Sign-in, but the spec does not say which cell holds the
  "Waiting for the owner to approve" chip. Suggest the Sign-in cell. Owner: web-designer.
- **N8. SI-7 at 1280, web.** "There is one owner of the family." is new copy with no key. Key it (`w.signin.new.oneOwner`) or drop it,
  since no Owner row is shown. Owner: web-designer.
- **N9. FS-4 approval sheet, both: loading, error and offline for Approve and Decline.** These are not written. Use the flow's own
  strings: "Approving..." or "Declining..." on the button, "Nothing was changed. Try again." on error, and disabled with "Needs a
  connection" when offline. Owner: mobile-designer, then web.
- **N10. tokens.md 6.1.** The row said "every slice 3 screen" and cited "(D4)". D4 is the Doctor Mode lock, and a token rule should
  not name a slice. Rewritten in this commit, and the row now notes that `size.targetMain` is not yet in `packages/ui/src/tokens.ts`.
  Owner: mobile-designer to confirm.

## Mobile against web: new copy, after this commit

| Screen | String (both platforms) | Was |
| --- | --- | --- |
| FS-1 handover | "These are the details your family saved. Check them and fix anything that is wrong." | web "Check your details. Change them if they are wrong." |
| FS-1 under 18 | refusal plus one button "OK", which goes to SI-1 | web "Back to sign-in" (SI-6 already uses "OK" then SI-1) |
| FS-1 loading | "Saving..." | mobile "Checking..." |
| FS-1 reason | "Add your date of birth" / "Name is needed" (STORY-100 AC2) | the name case was missing on both |
| FS-2, FS-5 | chip and banner "Waiting for the owner to approve" (STORY-092 AC7) | mobile FS-2 "Waiting for approval"; web FS-5 "Consent needed before you add reports"; web Calm "consent pending" |
| FS-4 text | every `consent.parental.*` entry in file order, title to grievance | both showed only the body and the promise; the withdraw and grievance entries were missing |
| FS-4 not parent | "Ask <child>'s parent or guardian to add them." with "OK" (`consent.parental.notParent`) | web "Ask <child>'s parent to add them" with "Back" |
| FS-4 decline | "Decline and delete? <Name>'s profile and the parent's agreement will be deleted. Nothing is kept. This cannot be undone." / "Declined. Nothing was kept." | web "Decline and delete? Nothing about this child will be kept.", no snackbar |
| FS-4 approval | the owner taps the child's row: a sheet on mobile, a dialog on web | web "on it", not placed |
| FS-3 to FS-6 stale link | "Only the owner or a caregiver can add a person" with Back | web "...add a child"; mobile not specified |
| FS-6 read | "Read this to <name>" opens `managed-985a8bdb`, Standard type | web "Read the screens to <name>" opened CN-1 to CN-4 in `type.calm.*`; mobile "large type" |
| FS-6 ticks | "<Name> can understand this and decide for themselves" and "<Name> understood and agreed to all of this" (`consent.managed.capacity`, `.agreed`) | mobile had no "agreed" tick (STORY-064 AC5); web left out "to all of this" |
| FS-6 method | required: "How did <Name> agree?" with "They told me, out loud" / "They signed a paper form" | web "optional", "Said aloud" / "Signed form" |
| FS-6 reason | "Tick both boxes to continue" (`consent.managed.reason`), then "Choose how they agreed" | mobile "Tick the box to continue"; web "Choose how it was agreed" |
| FS-6 extras | no witness field; no form photo in slice 3 | web had a witness text field (it has no column, and STORY-064 AC10 refuses extra fields); mobile had the photo, which is slice 4 (`evidence_document_id` is null in slice 3) |
| SI-5 | mobile bodies unchanged; web: a refused refresh goes to SI-1 with "Please sign in again. Nothing is saved in this browser."; `m.signin.again.wiped` is mobile only | the web row quoted old mobile copy, and the web Locked state said "shows SI-5" |
| SI-7 order | roles, optional switch (adults only), "This person is 18 or older", "Create invite" | mobile put the tick before the switch |
| SI-7 reason | "Choose a role first", then "Tick that this person is 18 or older" | web "Confirm the person is 18 or older" |
| SI-9 under 18 | "This person could not join. They must be 18 or older. You can add them as a child instead." plus link "Add a person" to FS-3 | both "Could not join: must be 18 or older..."; web linked "Add a child" to FS-4, which has no address of its own; mobile had no link |

**`m.signin.again.wiped`:** confirmed mobile only. The mobile SI-5 now says so. The web "What differs from Android" table says a
refused refresh goes straight to SI-1 with the "Nothing is saved in this browser" banner. That matches the built
`apps/web/src/SignInScreen.tsx` (status `again`, key `signin.status.again`).

## Accessibility and states

- **Labels and focus.** Labels sit above the fields on both platforms, and error text names the field. The web FS-6 focus order is
  now written. The "Decline and delete?" dialog has first focus "Cancel" on both. On mobile, the FS-1 refusal is announced as the
  screen title.
- **Targets.** Main buttons are 56 dp or px, Standard, and rows and links are at least 48. 200%: FS-6 keeps the long text in its own
  reading view, so the form stays short and the pinned "Save" never hides a field.
- **States.**
  - FS-1: all six (empty name, "Saving...", the error banner, "Needs a connection"; locked is not applicable because it comes before
    any lock; no permission is not applicable because every role passes FS-1).
  - FS-6: Saving, error, offline, and no permission (stale link) are designed.
  - The FS-4 approval sheet is missing its loading, error and offline states (N9).
- **Contrast.** No new colours; only existing tokens are used.

## Questions for the compliance-reviewer (the team lead relays)

1. B1: may "Nothing was saved. <Name> was not added." plus "This app can add <Name> only if they can decide for themselves." replace
   "...Ask the owner what to do."? Does "ask the owner" wrongly suggest the owner decides capacity (CONSENT.md 4.1)?
2. B2: after a Decline, may the creator's phone show the child's name once from its own copy? Or may the server keep a notice with
   only the creator's account id and the date? Or must the creator see nothing?
3. B3: does a line on SI-2, "This invite is for someone 18 or older.", meet "The invite text says so" (CONSENT.md 4.2)?
4. N2: may the FS-4 screen title be `consent.parental.title`, so the title is shown once and not twice?

## Fixes made in this commit (specs only)

- `docs/design/mobile/family-setup.md`:
  - FS-1: name reason line, shared date errors, sign-in cleared on refusal, "Saving...", and the S3-Q2 wording.
  - FS-2: chip text, and the owner taps the row to approve.
  - FS-4: the full parental text, and the approval entry.
  - FS-6: both ticks, field order, reason lines, Standard reading view, photo moved to slice 4, `consent.managed.*` keys.
  - The B1 and B2 lines marked PENDING.
  - No-permission line for stale links to FS-3, FS-4 and FS-6.
- `docs/design/mobile/sign-in-and-invites.md`:
  - SI-5: says it is mobile only, with catalogue keys.
  - SI-7: order, adults-only picker, reason rule, keys; the B3 sentence marked PENDING.
  - SI-9: AC5 words and the "Add a person" link.
- `docs/design/web/family-setup.md`:
  - FS-1: "OK", the handover line, the name reason, "Saving...".
  - FS-4 and FS-6: rewritten to match mobile and the consent texts.
  - FS-5 banner; Calm banner name; dialog and FS-6 focus order.
- `docs/design/web/sign-in-and-invites.md`: the SI-5 row and the Locked state; SI-7 order, reason, picker and the B3 marker; SI-9
  copy and link.
- `docs/design/tokens.md`: the 6.1 `size.target.main` rule text.

## Answers to web-qa e2e run 1 (20 Dec 2026; specs clarified in the same commit)

1. **FS-4 "Cancel" (STORY-092 AC12).** web-qa's reading is right. "Cancel" never saves. The notice "Ask <child>'s parent or
   guardian to add them." with "OK" shows only when "I am the parent or legal guardian" is unticked. When it is ticked, "Cancel"
   goes straight to Family. Written into mobile and web FS-4.
2. **Offline on web.** Yes. When the browser says it is offline, a screen that cannot load shows its offline wording: Family
   "Needs a connection" with "Try again"; Activity "Activity is available when online". The load-failed text is only for a request
   that fails while the browser says it is online. Written into the Offline state of web `family-setup.md`.
