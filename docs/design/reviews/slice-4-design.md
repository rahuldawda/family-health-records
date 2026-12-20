# Design review: slice 4 specs (CM-1, Calm shell, FS-11 withdraw consent, minimal FS-5)

Reviewer: design-manager. Date: 20 Dec 2026. Branch `docs/s4-design-web` at `6f8e0d9` (includes mobile `bac5683` and `18e585a`).
Specs only. Checked against `.claude/rules/ui.md`, OD-007, OD-012, OD-023, STORY-072, STORY-073, and STORY-101 and CONSENT.md 4.1 on
`s4/stories` (`d5c8aeb`). TRACEABILITY S4-Q2 and S4-Q3 were also checked.

## Verdict: APPROVED, with 1 blocking item on the story (not on the designs)

CM-1 (S4-1) and the Calm shell (S4-2) may be built now. FS-11 and minimal FS-5 (S4-4) may be built once B1 is done, because
the acceptance tests come from STORY-101. I made the copy and spec fixes below myself, on both platforms, in this commit.

## Blocking

**B1. STORY-101 contradicts CONSENT.md 4.1, and the designs follow 4.1.** The two came from different commits: STORY-101 in
`d5ffb92`, then compliance's withdrawal decision in `d5c8aeb`.
- Who may withdraw. The story says the managing caregiver or the owner (for a child, the owner or the consenting parent).
  CONSENT.md 4.1 says the owner, any caregiver, or whoever recorded the consent.
- Undo. The story lists "an undo" as out of scope. CONSENT.md 4.1 has a 7-day change of mind; an Undo is a fresh consent record.
- AC8 dates. AC8 says t + 23 and t + 30 days, with no 7-day window.

Fix: the requirements-analyst brings STORY-101 into line with CONSENT.md 4.1 and resolves S4-Q3. That means AC3 (who), an AC for
Undo (it records again through FS-6 or FS-4, and no reports can be added while withdrawn), and the AC8 dates and lines. QA's
tests then match the designs.
Hurts: the caregiver who withdrew by mistake and could lose Nani's reports; and the build, because the tests and the screens
would disagree.

## Fixed in this commit (mobile and web)

1. **FS-11 late line.** It said "Reports were deleted on <date>." But the profile is deleted together with its reports
   (STORY-101 AC9), so that line could never be true while the page exists. It now reads "Consent withdrawn. Reports will be
   deleted by <date>." Hurts: the owner, who would believe the data is gone while it is not.
2. **FS-5 withdrawn banner.** "Reports are deleted after <date>" did not say which date, next to an "Undo" button. It now reads
   "Consent withdrawn. You can undo this until <date>.", the same date as the confirm screen. Hurts: an older owner deciding
   whether there is still time.
3. **FS-11 invite line.** "The invite you made for <Name>" is wrong when a caregiver withdraws, because only the owner makes
   invites. It now reads "The invite for <Name> will stop working."
4. **Undo leave message.** FS-6 and FS-4 have their own leave messages ("...was not added", "Ask the parent..."), which are
   wrong for an existing profile. In Undo, "Nothing was changed. The withdrawal stands." replaces them.
5. **"or Calm sizes if Calm is chosen" on FS-11.** FS-11 is reached only from Family, which does not exist in Calm, so the
   clause could never apply. It is removed.
6. **Mobile FS-11: screen or dialog.** The text described both. It is now a full screen on Android and a dialog on web,
   "Cancel" comes before the button in focus order, and a loading state for the dates is added (web had one).
7. **Mobile FS-5 offline (the web designer's question).** I confirm the web adaptation: what is on screen stays, and the
   Withdraw row and "Undo withdrawal" show "Needs a connection". This is also what STORY-101 AC8 asks for ("disabled with
   'Needs a connection'"). Mobile now does the same. "Available when online" is only for opening the page offline with nothing
   loaded.
8. **Calm shell, "Show Doctor" in slice 4.** Both specs said it is "in the shell but opens Doctor Mode only in slice 7": a 72 dp
   main button that does nothing. Under S4-Q2 option A it is not shown, and neither is the Emergency card entry, until their
   slices; they are not greyed either. If the team lead picks S4-Q2 option B instead, this needs a design. Hurts: the
   70-year-old who taps the biggest button and nothing happens.
9. **Calm top bar, mobile.** "Settings icon" is now icon plus the word "Settings" (ui.md: every icon labelled; web already had
   the word). It is the only way a Calm user reaches CM-1 to switch back.

## Non-blocking

- **N1. FS-11 child line: compliance wording.** "Only do this if <Name>'s parent or guardian asked you to." reads oddly when the
  person withdrawing is the parent. Suggestion: "Only do this if you are <Name>'s parent or guardian, or they asked you to."
  Owner: compliance-reviewer, who reviews the S4-4 wording anyway.
- **N2. Undo for a child by a caregiver.** FS-4 then records a new parental consent. Say explicitly that the earlier owner
  approval stands and the child does not go back to "Waiting for the owner to approve". Owner: mobile-designer, then web.
- **N3. CM-1 on Android, system Back leaves the app.** Acceptable for a step that cannot be skipped, because CM-1 shows again
  on the next open. QA should cover it in the e2e flow.

## Walkthrough (70-year-old, Calm)
CM-1: two big cards with a word and a picture each, nothing chosen at first. "Continue" explains why it is waiting. She picks
Calm. The shell has three labelled tabs with plain empty states, and no dead button. To change her look: Home, "Settings",
"How the app looks" (two taps). Pass.

## Walkthrough (owner withdrawing for Nani)
Family, Nani, "Withdraw consent". One screen with five short lines and the server's dates, then "Withdraw consent", then "OK".
Undo goes through FS-6 again; that is deliberate (CONSENT.md 4.1). Pass after fixes 1 to 4.

## Addendum: S4-2 large text and Calm icons (design-manager, 20 Dec 2026)
Reviewed `docs/design/web/calm-mode.md` "Large text" and `docs/design/mobile/calm-mode.md` "Shell: large text and icons" at
`c6854ff`, against the PR #20 build findings P1 (bar covers content at 200%), P2 (words split) and P3 (nav after main).
Verdict: APPROVED, with these edits made in this commit:
1. Android trigger: `fontScale >= 1.15` or `width < 320 * fontScale` dp (was 1.3). Same threshold as web (20 tu at 360);
   the width part also covers Android's "Display size" setting. Team lead's decision: rows early are harmless, a split word is not.
2. Unselected row border: `color.outline` on both platforms (`outlineVariant` on `surface` is 1.63:1, below 3:1).
3. Rows at font scale 2.0 on 360 x 640 (about 232 dp): accepted, because the list scrolls away and is never pinned.
4. Trends icon: one picture, bars (Android I3, web Material `bar_chart`), not a line on web and bars on Android.
5. Show Doctor (slice 7) after the three tabs in Tab order (team lead); Android at normal scale keeps tabs last (TalkBack
   follows the screen), recorded as an accepted platform difference.
P1 is met by unpinned rows and a measured bar padding, P2 by `keep-all`/no hyphenation and the one-line test, and P3 by nav
before main. Still open: measure "Reports" (the 4.5 em estimate) in three browsers and on a device at 1.0, 1.15, 1.3 and 2.0;
check the View-drawn icons against web at 32 dp on a device.

### Addendum 2: PR #20 build questions (design-manager, 20 Dec 2026)
1. 768 x 800 at 200% shows the bar (24 rem is between the two triggers); the spec example said rows and is corrected.
2. Android 360 dp at font scale 1.13 and 1.14 shows rows (the width rule); the hook-test example is corrected.
3. The rail is 14 rem, as built; the text is corrected.
4. Above 200% text, tab words stay on one line and may be clipped (option c). Supported in full up to 200% from 320 px,
   measured in Chromium; see "Supported range" in `docs/design/web/calm-mode.md`.
