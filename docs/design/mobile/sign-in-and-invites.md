# Flow: sign-in and invites

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Names, glossary, shared strings: `docs/design/NAVIGATION.md`. Tokens: `docs/design/tokens.md`. Key prefix `m.signin.*`.

Purpose: a person with an invite gets in with Google only; nobody without a valid invite gets an account; the owner makes invites.

Stories: STORY-085 (Google sign-in), STORY-086 (invite only), STORY-066 (owner creates invite, link and QR), STORY-067 (accept invite),
STORY-065 (invite for an existing managed person, handover), STORY-069 (owner removes a member: what the removed person sees), STORY-080 (wipe messages), STORY-062 (owner-only).
Order for a new person (team-lead position, matches STORY-091 AC-2 and STORY-067 AC-1): open invite link or scan QR, SI-2 invite preview, CN-1 to CN-4 (consent), Google sign-in, join (the server redeems the invite and records consent in the same step), FS-1, CM-1, CM-2, Home. Nothing is stored before the join; "Not now" on any consent screen simply closes the flow. Returning member: SI-1, Google, Home.

## Screens

| ID | Title | One main action |
|---|---|---|
| SI-1 | Welcome | Continue with Google |
| SI-2 | Invite to join family "<Family name>" | Join |
| SI-3 | Invite problem | Back |
| SI-4 | This app is invite-only | Back |
| SI-10 | Use an invite (scan or paste) | Scan the QR code |
| SI-5 | Sign in again | Continue with Google |
| SI-6 | You are no longer in this family | OK |
| SI-7 | Invite someone | Create invite |
| SI-8 | Invite ready | Share |
| SI-9 | Open invites | none (a read-only list; Back) |

### SI-1 Welcome (CONSENT.md C1; compliance copy verbatim)
Layout, top to bottom, on `color.surface`, side padding `space.4`:
1. App name (working name, `type.headline`), no logo image with text in it.
2. Body (`type.body`, three short paragraphs): "This app keeps your family's medical papers in one safe place, so you can see them and show a doctor." / "To use it you need an invitation from someone in your family." / "We use your Google account to sign you in. We get your name, your email and the link to your profile picture. We ask Google for nothing else. We do not see your Google emails, photos or contacts."
3. Main button "Continue with Google" (filled, 56 dp, full width, Google "G" mark as an icon beside the words).
4. Outlined button "I have an invite link or QR code" (56 dp, icon qr_code_scanner) opens SI-10. This is the way in for a person who opened the app from the launcher.
5. Text button "Read how your data is used" (48 dp) opens the privacy page.
Copy keys: `m.signin.welcome.title`, `.body1..3`, `.cta`, `.privacy`.
Sizes: every screen a person sees before they have chosen a look (SI-1 to SI-6 and SI-10 included) uses the Standard scale: body 18 sp, Standard type tokens, 56 dp main buttons. The Calm scale (`type.calm.*`, 64 dp buttons) applies only once the person chooses Calm at setup (CM-1). Decision: owner, 20 Dec 2026, option B. Reason: no standard requires larger sizes (WCAG 2.2 sets no minimum text size; Android tap minimum is 48 dp), text already follows the phone's font scale to 200%, and the owner found the Calm sizes bigger than needed. SI-5 and SI-6 can also reach a person who has already chosen Calm (a returning member whose session ended, or one removed from the family); they still use Standard sizes, never `type.calm.*`, so the sign-in screens look the same for everyone. This replaces the earlier "Calm for everyone before a look is chosen" rule.
Behaviour: tapping the main button opens the Google account chooser (this is the returning-member path; a person with no account who signs in here reaches SI-4). Cancel returns to SI-1 with no error dialog (STORY-085 AC-3). A returning member (membership exists) goes straight to Home after Google; no invite needed (STORY-086 AC-5). A Google identity with no membership and no invite goes to SI-4.
A11y: heading is "Welcome" (announced first); focus order: body, button, privacy link. Button label for TalkBack "Continue with Google, button". Google mark `contentDescription = null` (the words are read).

### SI-2 Invite to join family "<Family name>" (invite preview, before sign-in)
Opens from an invite link (WhatsApp) or after scanning a QR (STORY-067 AC-7). Before consent and before Google, the app calls the Edge Function `invite-preview(token)` (rate-limited). It returns only the family's display name, the inviter's first name and the number of people. Member names appear only after joining. No account or record is created.
1. Title `Invite to join family "<Family name>"` (the owner asked, 1 Jan 2027, STORY-121: each thing is said once). While the invite is checked, and when that fails: "Join a family".
2. One line: "<Inviter first name> invited you. <N> people have joined." The first sentence is left out when the invite has no inviter (the set-up script makes the first one), the second at 0, the line when both are. Role line "You will join as <Role>." with the one-line meaning from NAVIGATION section 7 (role comes from the invite, shown by the preview as a word only if the function returns it; otherwise omit the line).
3. Line "This invite is for someone 18 or older." (key `signin.invite.adultOnly`), under the body and role line (B3). Main button "Join" (56 dp). Under it: "Next: a few short privacy pages, then Google sign-in, which gives us your name, your email and the link to your profile picture."
4. Text button "Not now" closes the app screen and returns to SI-1; nothing is stored.
"Join" opens CN-1. After CN-4 the Google chooser opens; on success the app redeems the invite and records consent in the same step, then FS-1. If sign-in or the network fails after Google, the invite stays unused and "Try again" works.
Handover invite (STORY-065): body "<Inviter first name> has kept <Name>'s reports for you. Join to take them over." (the person's first name is not returned by the preview; if the function does not return it, the line reads "<Inviter first name> has kept your reports for you.").
Preview failure (offline, rate-limited): "We could not check this invite. Try again." with "Try again"; unknown, used or expired: SI-3.
Keys: `m.signin.invite.title`, `.titlePlain`, `.by`, `.people`, `.bodyHandover`, `.role`, `.cta`, `.next`, `.notNow`.
A11y: focus order title, body, role, the 18 line, Join, Not now (same as web).

### SI-3 Invite problem (one screen, variants; no hint whether a token existed)
Variants: expired "This invite has expired; ask for a new one"; used "This invite has already been used"; unknown "This invite can't be used"; already a member "You're already in a family". A handover invite opened with a different Google account than the one the owner entered shows the unknown variant "This invite can't be used" (`invite_unusable`), with no hint about the email or which account was expected; the invite stays unused. Layout: error icon (`color.error`) + title in words, one sentence "Ask the person who invited you to send a new one.", main button "Back". Already-a-member is not an error (design section 171, 25 Dec 2026): the same title words with no error icon and no error colour, one sentence "If this invite is from your own family, you do not need it. Nothing has changed.", and "Back". Keys `m.signin.problem.expired|used|unknown|member|memberNote`. Already-a-member is detected after Google sign-in and shows the same screen.

The answer waits for the steps before Home (STORY-067): a link tapped during sign-in, consent, "About you", "agree again", the choice of look or "Please read" is acted on after that step, once. It also waits while a screen holds work or an answer not yet put away (design section 172): a report being added (to the end of "Saved" or the refusal), a download (until its result is put away), a value being typed or an answer that can still be undone, the correction sheet, "Add person" and "Invite someone" with its new link. "Back" on already-a-member goes to Home, never to sign-in.

### SI-4 This app is invite-only
After a Google sign-in that has no invite or membership. Title "This app is invite-only". Body "Ask your family for an invite link" (STORY-086). Main button "Back" returns to SI-1. No account was created; say so: "We did not make an account for you." Add a short how-to under the body: "Have a link? Open the link in the message your family sent you, or choose I have an invite link or QR code on the first screen." (button "I have an invite link" opens SI-10). "How do I get an invite?" expandable text: "Ask the owner of your family to make one: they open More, Family, Invite someone, and send you the link or show you the QR code." Nothing else offered (no "request invite").

### SI-10 Use an invite (scan or paste)
**v1: paste only (OD-042, owner, 25 Dec 2026).** The scanner inside the app and its camera permission are v1.1; in v1 the phone's own camera app reads the code. So in v1 the button on SI-1 and SI-4 says "I have an invite link", as built. What follows about scanning is for v1.1.
Reached from SI-1 and SI-4. Regions: title "Use an invite"; main button "Scan the QR code" (56 dp, icon qr_code_scanner; opens the in-app scanner with the camera permission shown first as in UP-3 copy, and a live label "Point the camera at the QR code"); outlined button "Paste the link" which shows a field "Invite link" (label above, 56 dp) with the Paste action from the clipboard and a button "Continue"; helper text "Your family's owner can show you the QR code or send you the link." Both paths end at SI-2. A link that is not an invite: "This is not an invite link." If the camera is denied: "The camera is off for this app. You can paste the link instead." with "Open phone settings".
Keys `m.signin.use.*`. Standard sizes as SI-1.

### SI-5 Sign in again
When refresh fails (STORY-085 AC-4). Body "Please sign in again. Your saved reports are still on this phone." Main button "Continue with Google". Two cases (slice 2 decision): a network failure on refresh keeps the session and the saved copy, and the person stays where they are (offline banner, not this screen). A refresh the server refuses (sign-in no longer valid) wipes the saved copy on the phone first, then shows this screen; the body in that case reads "Please sign in again. For your safety, the reports saved on this phone were removed. They come back when you sign in." (key `m.signin.again.wiped`). Wipe runs before the screen draws (STORY-080). Both SI-5 bodies are Android only: the web caches nothing (OD-007), so on web a refused refresh goes to SI-1 with the banner "Please sign in again. Nothing about your records is saved in this browser." and has no wipe step (web `sign-in-and-invites.md`, "What differs from Android"). Catalogue keys: the shared catalogue has no `m.`/`w.` prefix, and the web text already uses `signin.status.again`, so the Android bodies need their own keys (`signin.again.body`, `signin.again.wiped`), never `signin.status.again`.

### SI-6 You are no longer in this family
Shown on the next sync after the owner removes the person (STORY-069 AC-2). Body "The owner removed you from this family. Your records saved on this phone have been removed." Main button "OK" then SI-1. Wipe runs before this screen draws.

### SI-7 Invite someone (owner only; standard mode; More, Family, "Invite someone")
Regions: (1) "Who is joining?" radio list of roles (Caregiver, Member, Viewer; Owner not offered because there is one owner), each row shows role and its one-line meaning, 72 dp rows; default none selected. (2) Optional switch "This is for someone already in the app without a phone" shows a picker of managed people with no account (STORY-065), hidden when none exist. The picker lists only people who are 18 or older today; a child cannot be handed over (STORY-065 AC9). When a person is picked, a field appears under the picker (R13): label above "Their Google email", help text under the label "Use the Google account <name> will sign in with.", 56 dp, email keyboard, no autofill suggestion, required. Ordinary invites (no person picked) ask for no email. The invite works only for that Google account; the email is checked on the server, never shown again, never stored readable, and not repeated in SI-8 or SI-9. Errors, shown under the field once the person leaves it or presses Create invite, naming the field: empty "Their Google email is needed"; malformed (no @ or no dot after it, or spaces) "This does not look like an email. Check it and try again." (3) Required tick, directly above the button: "This person is 18 or older" (unticked by default; `m.signin.new.adult`). The invite text says so too (B3): see SI-2 and the Android share text in SI-8. A child is not invited; a child is added with "Add a person" (FS-3). (4) Main button "Create invite", disabled until a role is chosen and the tick is set. The reason line beneath names the first thing missing: "Choose a role first", then "Add their Google email" (handover only), then "Tick that this person is 18 or older" (tokens section 2.2). Same order and words on web.
Keys `m.signin.new.title|role|forPerson|adult|cta|reason.role|reason.adult` plus (catalogue `signin.new.*`) `signin.new.email.label` ("Their Google email"), `.help` ("Use the Google account {name} will sign in with."), `.error.empty`, `.error.invalid`, `signin.new.reason.email` ("Add their Google email"). Standard sizes (OD-023).
Rules: an invite for the Owner role cannot be created (L6, STORY-066 AC4); the list shows no Owner row. Handover invite for a person who already has an account is not offered (rejected server-side, STORY-065 AC-5).

### SI-8 Invite ready
Regions: QR code (min 240 dp square on white with a quiet zone, decodes to exactly the link); the link text (selectable, `type.bodySmall`); lines "Expires on 26 Dec 2026" and "Works once" (STORY-066 AC-3); main button "Share" (system share sheet; web: "Copy link"). Secondary text button "See open invites". The QR is an image with no text baked in; its `contentDescription` is "QR code for the invite link; use Share to send the link instead".
Android share text: the link, then a new line "This invite is for someone 18 or older." (same key as SI-2). Web "Copy link" copies the bare link; SI-2 carries the sentence for web. Keys `m.signin.ready.expires` ("Expires on {date}"), `.once` ("Works once"), `.share`.

### SI-9 Open invites
Read-only list, each row: role, who it is for ("For <name>" for a handover invite, or "New person"), "Expires on <date>". The email is never shown. Empty: "No open invites". Expired invites and ones used normally are not listed. The under-18 row stays listed until that invite's expiry date, like an open invite, then disappears (N4). An invite that was used but refused because the person is under 18 stays listed, with an alert icon, as "This person could not join. They must be 18 or older. You can add them as a child instead." (the exact words of STORY-066 AC5 and CONSENT.md 4.2; key `m.signin.open.under18`; the owner sees only this reason, never a name, date of birth or age; STORY-100 AC8). Under it, a text link "Add a person" (48 dp) opens FS-3, where a date of birth under 18 leads to FS-4. Same on web. Cancelling an invite is not in the PRD (STORY-066 out of scope): no cancel control; open question O3.

## States (all six)

| State | SI-1 to SI-6 | SI-7 to SI-9 |
|---|---|---|
| Empty | not applicable; SI-9: "No open invites" | SI-7 no managed people: the switch is hidden |
| Loading | Button shows a spinner plus words "Signing in..." and is not tappable; with reduced motion, static words only. Accept step: "Joining..." | "Creating invite..." on the button |
| Error | No network: "You need internet to sign in" (`m.signin.error.offline`) with "Try again". Google failure: error banner (`errorContainer`) "Sign-in did not work. Try again." Sign-in cancelled: back to SI-1, no dialog | Creation fails: no link shown, banner "We could not make the invite. Try again." |
| Offline | SI-1: button stays enabled but shows "You need internet to sign in". Already-signed-in users never see SI-1 offline; they open their saved copy (STORY-080) | "Needs a connection" on the button, which is disabled with that reason line |
| Locked | A signed-in member opening an invite link while the app lock is on: lock screen CM-6 first, then SI-3 "already in a family". A person with no account has no lock. Not applicable otherwise | Lock screen first; after unlock the screen resumes |
| No permission | A signed-in user with a valid invite but already in a family: SI-3 "You're already in a family group" | Owner sees SI-7/8/9. Caregiver, Member, Viewer: the "Invite someone" row is not shown. If reached by a stale link: "Only the owner can invite people" with Back. Calm Mode: no invite menu |

## Calm Mode variant
SI-1, SI-2 and SI-5 each have exactly one large button and the inviter's name. They are shown before a look exists, so they use Standard sizes (56 dp buttons); nothing in this flow switches to `type.calm.*`, because Calm is chosen later (CM-1). SI-7 to SI-9 do not exist in Calm Mode (STORY-066); an owner who wants to invite switches to Standard.

## Accessibility (flow-wide)
Focus order follows reading order; first focus is the screen title. Buttons 56 dp or more (all screens in this flow, since no look is chosen yet). At 200% font the text scrolls and the main button stays pinned to the bottom, never covered (tokens 6). Errors are announced as live regions and carry an icon plus words. The QR has a text alternative (the Share button). No timers on any screen.

## Decisions
- Team-lead position (not an owner decision): `invite-preview(token)` returns only the family display name, the inviter's first name and the number of people.
- OD-019 (decided 19 Dec 2026): real Google sign-in is checked by the owner each release; CI uses a stand-in provider. No design impact.
- OD-010 (decided 19 Dec 2026): owner transfer, FS-10 (reached from the leave and delete screens).
- Cancelling an open invite is not in the PRD and not designed; invites expire after 7 days (O3).
- The app name is decided: "Family Health Records" (OD-043, 25 Dec 2026). SI-1 already uses it.
