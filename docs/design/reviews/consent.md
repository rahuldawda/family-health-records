# Design review: consent, disclaimer, privacy, download, delete (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/consent.md` and `docs/design/web/consent.md`, against `docs/compliance/CONSENT.md` (C1 to C9),
STORY-067, 087, 088, 090 and 091, and DISCOVERY_SUMMARY D10 and D12.

## Verdict: CHANGES NEEDED (2 blocking, 7 non-blocking)

## Walkthrough: a 70-year-old giving consent
1. CN-1 "What this app keeps about you": short bullets, "Step 1 of 4" in words, "Continue". Clear.
2. CN-2: a statement, a list of family members, an unticked checkbox row, and "I agree" (disabled with the reason "Tick the box to continue"). She understands that she must tick, and the 56 dp row target is good.
3. CN-3 "Where your data lives": four blocks. This is the hardest screen, but each block has a heading of icon and word. It is acceptable.
4. CN-4 "Please read", then "I understand". Clear.
5. Later, in Calm: Settings, "Delete my account". She meets a filled "Keep my account" first and two plain confirmations. She cannot delete by accident. Good.

## Findings

### Blocking
1. **Both platforms, CN-1 to CN-4 (position in the join flow) and the CN-2 member list.** These screens are drawn as if the person is already signed in. "Not now" "signs out", and CN-2 lists "<Name>, <Role>" of everyone in the family, which the spec says is "shown only after the person signs in". STORY-091 AC-2 and STORY-067 AC-1 require consent before Google sign-in and before any account exists (see the sign-in review, finding 1). Required changes: (a) CN-1 to CN-4 run before Google. (b) "Not now" and "No, do not join" return to the start and create nothing (STORY-091 AC-3); they must not say "sign out". (c) The CN-2 list of names cannot appear before sign-in. Either drop it, or show only what the unsigned-invite rule (sign-in O1) allows, for example "Your family has 9 people". The role meanings stay. Hurts: every new member (an informed-consent and DPDP breach), and the build (the ACs fail).
2. **Mobile, CN-7 (delete account): an open item shown as decided, and mobile and web disagree.** The mobile copy promises "We will send you an email when it is done" and "within 30 days". The web, following DISCOVERY_SUMMARY D12, shows "[How you are told it is done: OPEN, pending owner]" and "live data within 23 days, backups gone within 30 days". The confirmation channel is not decided, and no email service is in the architecture. A user told to expect an email may wait for one that never comes. Mobile must use the web's placeholder and the D12 timing until the owner decides, and both must use the same keys. Hurts: a person deleting their account, and the rule that nothing open is shown as decided.

### Non-blocking
3. **Both platforms, CN-3.** "deleted files stay in the bin 30 days": the glossary word is "Trash". "Some storage companies may be outside India: [OPEN]" is correctly marked so it cannot ship. Hurts: consistency.
4. **Both platforms, D1 ("papers", "profile", "group").** CN-2 says "every person in your group can see every person's profile". Two banned glossary words are in the most important sentence. The recommendation (change the compliance copy to the glossary words) is right, and either outcome is workable. Make sure the strings are changed before translation.
5. **Both platforms: local decision numbers collide with DISCOVERY_SUMMARY.** "D3 (B-Q5) owner leaving" is DISCOVERY_SUMMARY D10, and "D2 re-consent" is not in DISCOVERY_SUMMARY at all. Cite the DISCOVERY_SUMMARY number, or mark the item as a compliance question. Hurts: the team lead tracking decisions.
6. **Both platforms, CN-7 owner with members.** "Choose a new owner first", with a note that owner transfer is not designed. That is workable under either D10 option (block, or transfer first). With transfer, a link to the transfer screen is needed later.
7. **Web, 1280 step list.** I approve it as drawn (text, not links, after the screen in the DOM, hidden in Calm). It is the one sanctioned place where grid placement differs from DOM order; keep it the only one.
8. **Web, CN-6.** The `beforeunload` prompt only while the export runs is approved. "The largest size that works" is still unverified. If streaming is not feasible, the page must state the limit before the user presses "Download".
9. **Mobile, CN-5.** The nominee row is hidden while OPEN. That is correct, and the policy page (public-pages) does the same.

## Consistency check
The copy and keys match except for finding 2. The web variants ("In this browser", "No cloud AI" without Gemini Nano) are justified and are listed for compliance wording (W1).

## Accessibility check
Real headings, "Step n of 4" in words, the checkbox row as one target, reason lines as live regions, focus never first on a destructive button, two confirmations in Calm, and the button pinned at 200% on Android. All pass.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier findings 1 and 2 resolved; 2 new non-blocking)

- **Finding 1 (position in the flow, member list): resolved.** CN-1 to CN-4 now run before Google sign-in on both platforms. "Not now" and "No, do not join" close the flow, return to SI-1 and store nothing; neither says "sign out". CN-2 shows only "<Family name> has <N> people" from `invite-preview`, and no names before joining. Re-walk as the 70-year-old: Join, four short steps, Google, About you. Clear.
- **Finding 2 (deletion copy): resolved.** Mobile CN-7 now uses the D12 timing ("live data within 23 days", everything within 30 days) and the open placeholder for how the user is told. No email is promised. Mobile and web now match.
- New, non-blocking:
  - N1. The CN-4 main button reads "I understand" on Android but "I understand, continue with Google" on the web. The web wording is better, because it tells her that Google opens next. Use it on both (same key).
  - N2. Mobile CN-4 still says the button "stores the acknowledgement time". Before sign-in nothing is stored: the time is kept on the device and written at join with the other consent records. Reword it so it cannot be read as storing data before consent.
- Findings 3 to 9 stand as non-blocking (finding 5, the decision numbers, is partly fixed: CN-7 now cites DISCOVERY_SUMMARY D12).
