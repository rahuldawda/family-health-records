# Flow: consent, disclaimer, privacy, data download and account deletion

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Copy source: `docs/compliance/CONSENT.md` sections 1.2 to 1.9 (compliance guidance, not legal advice; a lawyer must review before friends' families are invited). Wording below is reproduced from it; compliance-reviewer owns changes. Key prefix `m.consent.*`.

Purpose: informed, specific, withdrawable consent before any family data is shown, then a lasting place to read, download and withdraw.

Stories: STORY-091 (privacy policy and consent screens), STORY-090 (disclaimer), STORY-092 (child consent, screen is in `family-setup.md` FS-4), STORY-087 (download my data), STORY-088 (delete account), STORY-080 (wipe), STORY-067 AC-9 (consent before group records).

## Screens

| ID | Title | One main action |
|---|---|---|
| CN-1 | What we keep (C2) | Continue |
| CN-2 | Your family can see this (C3) | I agree |
| CN-3 | Where your data lives (C4) | Continue |
| CN-4 | Please read (C6) | I understand |
| CN-5 | Your privacy (C8; Settings, Privacy) | none: a list of three rows |
| CN-6 | Download my data | Download |
| CN-7 | Delete your account (C9) | Delete |

Sequence for a new person (team-lead position 1): invite link or QR, SI-2 invite preview, CN-1, CN-2, CN-3, CN-4, then Google sign-in, then join (the server redeems the invite and records consent in that one step), then FS-1. These four screens run BEFORE sign-in: no account, profile or record exists while they are shown, and the app shows no member names. Each screen shows "Step n of 4" in words (not only a bar), one idea per screen, no pre-ticked box, "Back" on all but CN-1, and "Not now" at CN-1 and CN-2 which simply closes the flow and returns to SI-1, with nothing stored (STORY-091 AC-3). No scroll-to-bottom gate: text is short enough to read on one screen at 100% and scrolls at larger sizes.

### CN-1 What we keep
Title "What this app keeps about you". Bullets (`type.body`, 24 dp apart): "Your name and email from Google." / "Details you add: age, blood group, allergies, medicines, insurance, emergency contact." / "The medical papers you add (photos and PDFs) and the test results read from them." / "A record of who added, opened or deleted what." Then "Why: to show your papers and your test results over the years, and to show them to a doctor when you choose." and "We do not sell your data. We do not show ads. We do not use your data to train anything." Main "Continue". The secondary text button is "Not now" (closes; nothing stored).

### CN-2 Your family can see this
Title "Everyone in your family group sees everyone's papers" (compliance text; note the glossary says "family", see D1 below). Body: "In this app, every person in your group can see every person's profile, papers and test results. This is how families share. It is not possible to hide one paper from one person." Then "<Family name> has <N> people." (the count and family name come from the rate-limited `invite-preview` function; this screen runs before sign-in, so it shows no member names. Names are shown only after joining, in Family). Role lines (Owner, Caregiver, Member, Viewer with meanings). "If you do not want a certain person to see your papers, do not join this group, or ask the owner to remove that person. You can see who looked at what in the Activity list."
Checkbox row (56 dp row is the target, not just the box), unticked: "I understand that everyone in my group can see my papers". Main button "I agree" is disabled until ticked, with the reason line "Tick the box to continue". Secondary outlined button "No, do not join" closes the flow and returns to SI-1; nothing was stored, so nothing is deleted. Two buttons here is deliberate: the choice is the point of the screen; "I agree" is the only filled one.
A11y: checkbox announced "I understand ..., checkbox, not checked"; reason line is a live region.

### CN-3 Where your data lives
Four short blocks with a heading each (icon + word): "Your papers (files)": private storage at Cloudflare (and, later, Backblaze); random file names; opened with a link that works for 5 minutes. "Your test results, medicines and profile": a database at Supabase in India (Mumbai). "On your phone": a locked copy of your own records, wiped when you sign out. "Backup": nightly copy, locked, kept 7 days; files are not backed up; deleted files stay in the Trash 30 days. Then a highlighted block "No cloud AI": "Your papers are read on your own phone. They are never sent to an AI company. On some phones, the phone's own built-in AI (Gemini Nano) helps read messy reports. It runs inside the phone. Anything it suggests is shown to you to check before it is saved."
The line "Some storage companies may be outside India: [OPEN until bucket regions are confirmed]" is shown as a placeholder: the screen cannot ship until compliance fills the real regions (CONSENT.md 9, item 4). "Gemini Nano runs inside the phone" must not change until compliance verifies it (CONSENT.md 8.4). Main "Continue".

### CN-4 Please read (disclaimer, C6)
Title "Please read". Body: "This app is not a medical device. It stores your reports and shows the numbers that are printed on them. It does not diagnose, treat, or give medical advice. Numbers read by the app can be wrong: always check them against your report." Bold line "Always consult a doctor before making any health decision." Main "I understand" (STORY-090 AC-2; stores the acknowledgement time after the join) with the line under it "Next you sign in with Google." The button then opens the Google chooser. The web adopts the same label and line (NAVIGATION section 10). The same text opens from Settings, About (`m.consent.disclaimer.*`). The short footer string `disclaimer.footer` (the approved long text (`disclaimer.footer`, `docs/compliance/DISCLAIMER.md`)) is a separate catalogue entry and the same words; one catalogue source for both (STORY-090 AC-1).

### CN-5 Your privacy (Settings, Privacy; C8)
Reachable in two taps from Home in both modes (Settings, Your privacy). Regions: line "You agreed to the privacy policy on <date>." (STORY-091 AC-6); rows (72 dp, icon + words): "Read the privacy policy" (opens the web page), "Download my data", "Export the family's records" (Owner only, SC-6), "Delete my account", "How to complain": text "Write to <grievance contact, owner to fill in>. We reply in 7 days and fix or explain within 30 days. You can also complain to the Data Protection Board of India." Nominee row: not shown (OPEN, CONSENT.md 8.5). "Correct anything wrong: edit it in the app" is a one-line note. The disclaimer is reachable here too.
Withdrawal is "one tap, same effort as joining": the "Delete my account" row is on this screen, not buried.

### CN-6 Download my data (STORY-087)
Body: "You will get one file with your details, reports, test results and emergency card. For anything else we keep about you, ask the app administrator. It is made on your phone and not stored on our servers." Main button "Download". Android opens the system "Save to" picker (no default shared folder). Progress: "Adding report 12 of 200" (words plus number; reduced motion: no bar animation). Done: "Saved. Open the folder" (secondary). Partial: "1 file could not be added: <name>. Try again" lists missing files with "Try again" (STORY-087 error). Note shown: "Reports you added for other people are not in your file; only their date, type and the person's name are listed."

### CN-7 Delete your account (STORY-088; irreversible, so an explicit confirm)
Step 1 (this screen). Title "Delete your account". Body (C9 verbatim): "This will remove your name, your records and your files from this app within 30 days." Then the line "The confirmation is shown at request time, with the completion date (OD-012, decided 19 Dec 2026). No deletion email is promised. Bullets: "Papers you added for other people stay with them." / "Your own papers are removed." / "Your data, backup copies included, is gone within 30 days of your request (live data within 23 days)." / "Your family will see that you have left." Offer first: outlined button "Download my data first" (goes to CN-6). Main filled button is "Keep my account" (the safe choice is the main action); the destructive one is "Delete" (outlined, `color.error` text and icon delete, 56 dp), placed lower with 32 dp gap.
Step 2 (dialog, plain words): "Delete your account? After 7 days this cannot be undone." Buttons "Delete my account" (error style) and "Keep my account". In Calm Mode two confirmations in plain words (STORY-088 edge): the second says "Last check: your own reports will be removed for good. Delete?".
After confirming: signed out on all devices, cache wiped (STORY-080), screen "Request received. Your data will be gone by <completion date>." with main "OK" (OD-012, decided 19 Dec 2026: confirmation is shown at request time; v1 sends no email, OD-033).
Owner with other members remaining: the request is refused (OD-010, decided 19 Dec 2026): "You are the owner. Transfer ownership first." with the main button "Transfer ownership" (FS-10) and no delete button.

## States (all six)

| State | CN-1 to CN-4 | CN-5 to CN-7 |
|---|---|---|
| Empty | not applicable | CN-5 never empty. CN-6: account with no reports: "Your file will have your details only." |
| Loading | Saving the agreement: button shows "Saving..." and is disabled; no health data is drawn behind | CN-6 progress as above; CN-7 "Sending request..." |
| Error | Save fails: stay on screen, banner "We could not save your answer. Try again." No group data is shown (STORY-091 edge) | CN-6: file missing list; CN-7: "We could not send the request. Nothing was deleted. Try again." |
| Offline | "Needs a connection" on CN-2 and CN-4 buttons (consent needs a connection) | CN-5 readable offline except the policy link ("Needs a connection"); CN-6 and CN-7 show "Needs a connection", buttons disabled with that reason |
| Locked | App lock is not yet set up during consent; after setup the lock screen precedes CN-5 to CN-7 | same |
| No permission | Every role must consent. Consent is not role dependent | Every role may download and delete own account. Owner delete refused as above. A person under 18 has no account (children have profiles only; parental consent is FS-4) |

Agree again after a new privacy or family text (STORY-110, 23 Dec 2026): CN-1 to CN-3 are shown before Home in the person's chosen look, with the title "We changed our privacy policy". On every screen the refuse button is "Not now", never "No, do not join", and "Download my data" and "Delete my account" are offered. An app without the new text shows "This app needs an update" (web: "This page needs an update") with the same two rows. Words, ids, order and states: `docs/design/contracts/STORY-110.md`.

## Calm Mode variant
Applies only to people who have chosen Calm (CN-5 to CN-7 in Settings, and any later re-consent). CN-1 to CN-4 at first join come before a look is chosen, so they use Standard sizes (body 18 sp, `type.*` tokens, 56 dp buttons; owner decision 20 Dec 2026, option B). Calm: same screens, `type.calm.*` sizes, 64 dp buttons, one idea per screen already. Read-aloud: the whole statement is one TalkBack container so "Read from top" reads it all. CN-7 uses two plain confirmations. CN-5 to CN-7 sit under Settings (level 2), delete confirm is level 3.

## Accessibility
Body text `type.body` (Calm 22 sp, only after Calm is chosen) at reading age about 12; headings are real headings for TalkBack navigation; checkbox row is one target; error and reason lines are live regions; at 200% font the button stays pinned and the text scrolls; focus never lands on a destructive button first.

## Decisions
- OD-012 (decided 19 Dec 2026): deletion timing and confirmation as in CN-7.
- OD-010 (decided 19 Dec 2026): the owner transfers ownership before leaving or deleting (FS-10).
- OD-003 (decided 19 Dec 2026): Owner-only "Export the family's records" row on CN-5 (SC-6 in `secondary-screens.md`).
- OD-009 (decided 19 Dec 2026): relatives only until an Indian privacy lawyer reviews; managed adults need recorded consent (FS-6).
- Compliance work, not owner decisions: change consent copy from "papers", "profile", "group" to "reports", "person", "family" (team lead aligns CONSENT.md); bucket regions and grievance contact placeholders; whether a new policy version forces re-consent.

## Interim (slice 5-6) (added 20 Dec 2026; S5-B5)

### Disclaimer step for people who joined before it existed (CN-4 again)
Who: anyone whose account has no stored acknowledgement time (STORY-090 AC2 and AC4), on the first open after the update that adds it. New people see CN-4 in the join sequence and never meet this step.
When: after the lock screen (CM-6) if the app lock is on, and before Home. It shows once; after "I understand" it never returns. It is not part of the three tabs and has no tabs under it.
Look: it follows the look the person already chose (Calm 22 sp text and a 64 dp button; Standard `type.body` and `size.targetMain`). The rule "screens before a look exists use Standard" applies only to the join sequence.
Regions: title "Please read"; the CN-4 body and the bold line "Always consult a doctor before making any health decision." unchanged; main "I understand" with the line under it. The line "Next you sign in with Google." is not shown here (the person is already signed in). Text button "Sign out" (48 dp; Calm 64) as the other way out, so the step is never a dead end. No "Not now" (the acknowledgement is required to continue).
States: Loading: "Saving..." on the button, disabled. Error: "We could not save your answer. Try again." with the step kept. **Offline: the step is shown from the bundled text and "I understand" works; the acknowledgement is queued on the device and sent when the connection returns (compliance ruling, 21 Dec 2026; `docs/design/contracts/S5-B5.md` Decision 8).** The emergency card stays reachable from the step. Locked: lock first. No permission: every role.
Accessibility: focus starts on the title; the body is one text element; "I understand" is the first button in focus order, "Sign out" the second.

### About and disclaimer (Settings row, SC-5)
Opens the same text as one scrolling screen with Back, no "I understand" button, then the app name, version and licences. The footer rule does not apply.
