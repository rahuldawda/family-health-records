# Design review: slice 2 built UI (sign-in, invite, consent, app lock, privacy pages)

Reviewer: design-manager. Date: 19 Dec 2026. Branch `int/s2`, commit `05d5e3c`.
First pass on `c46edee` (5 blocking). This is the second pass.

Checked against `.claude/rules/ui.md`, `docs/design/mobile/{sign-in-and-invites,consent,calm-mode,secondary-screens}.md`,
`docs/design/web/{sign-in-and-invites,consent,public-pages}.md`, `docs/design/tokens.md`, `docs/design/NAVIGATION.md`, and
the consent texts in `docs/compliance/consent-texts/`.

Evidence:
- Web: I ran the dev server, mocked `invite-preview` and a signed-in session, and took Chromium screenshots of every
  slice 2 web screen and state.
  - Widths 320, 360, 640 (text at 200%), 768 and 1280 px, in light and dark.
  - axe (WCAG 2.2 AA tags) on each: 0 violations.
  - No sideways scrolling at any width.
  - Focus lands on the h1 on arrival, and the tab title is "screen - app name".
  - Tab order on SI-1 and CN-2 matches the spec.
- Mobile: reviewed from code only. There is no emulator in this session.

## Verdict: APPROVE PENDING MOBILE SCREENSHOTS (third pass, `dc58861`; 0 blocking, 3 non-blocking left)

Third pass, 19 Dec 2026: a diff check of `54f64b9..dc58861` (apps, packages/i18n, e2e), plus a web re-measure at
`dc58861`. Both blockers and findings 3 to 13 are resolved; the table is at the end of this file. Approval becomes final
once the mobile screenshots listed at the end show the same screens this code draws. If a screenshot shows a
difference, that one screen gets a short review; nothing else is re-opened.

Second pass (kept below as written): CHANGES NEEDED, 2 blocking. B4 landed in `502556f`.

## Walkthrough: a 70-year-old joining (Android, from code)
1. She taps the invite link in WhatsApp. SI-2 "You are invited" shows Ravi, the family name and the count, with "Join". Pass.
2. CN-1 "Step 1 of 4", then "Continue". The first button after the text is "Read how your data is used", not "Continue"
   (finding 6).
3. On CN-2 she presses the phone's Back to reread CN-1. The app leaves the screen instead of going one step back
   (finding 2). Before Android 12 the process ends and the invite is lost: she has to find the WhatsApp link again.
4. CN-2: she taps the row, a tick appears, "I agree" works. CN-3, then CN-4 "I understand", then Google, then Home.
   If the join fails, she stays on CN-4 with the banner and can press the button again. Pass.
5. Later she removes her phone's screen lock. On opening, the lock screen says "Use your fingerprint, face or phone PIN"
   with "Unlock". Only after she taps it does it explain "This phone has no screen lock now", offering
   "Open phone settings" and "Sign in again with Google". It is said plainly and nothing is skipped. Pass, with finding 3.

Web: the same path works end to end in the screenshots. After a failed Google return, "Join" now resumes without
repeating the four steps.

## First-pass blocking items
| # | Item | State |
|---|---|---|
| B1 | Lock screen with no screen lock / a failed check | Resolved. `LockScreen.tsx` has `problem`. The banner is a live region. "Open phone settings" and "Sign in again with Google" are there (team lead decision B). It never unlocks. Wording: finding 3 |
| B2 | Turning the lock off failed silently | Resolved. `decideLockToggleWithReason` gives `needs_screen_lock` and `not_confirmed` (tested in `STORY-078.lock-reason.test.ts`). The 72 dp row is one switch target. The description and "Then come back and turn this on." are added |
| B3 | No on-screen Back, screens not wired in | Resolved. `AppRoot.tsx` wires every screen. A labelled `BackButton` is on Settings, Your privacy, Policy and Use an invite |
| B4 | "I have an invite link or QR code" with no scanner | Resolved in `502556f`. The button and the SI-4 how-to say "I have an invite link". The SI-10 title is "Use an invite" |
| B5 | Web sign-in pages not at the Calm scale | Resolved. `.page-calm` gives 22 px text and 64 px targets on SI-1, SI-2, sign-in-again, SI-3 and SI-4. Confirmed in the screenshots (superseded 20 Dec 2026 by the owner's option B: `.page-calm` is removed, these pages are Standard; see the fourth pass) |

## Findings

### Blocking
1. **RESOLVED in `502556f`.** Android SI-1, SI-4 and SI-10, `signin.welcome.useInvite` and `signin.inviteOnly.haveLink`. The button still reads
   "I have an invite link or QR code", and SI-10 has no scanner. A person holding a QR code lands on a paste field and
   fails on her first try. The team lead says the change is coming (qa-lead first changes the assertion, then the
   catalogue). Change both strings, to "I have an invite link" and "...or choose "I have an invite link" on the first
   screen." Hurts: the 70-year-old with a QR code.
2. **Android CN-1 to CN-4, `apps/mobile/src/AppRoot.tsx` (BackHandler).** On `consent`, the handler returns `false`, so
   system Back and the back gesture leave the app instead of acting like the on-screen "Back". This breaks
   NAVIGATION ("System Back ... behave exactly like the on-screen buttons") and the tap-and-gesture rule in reverse.
   The same applies to `signin`-reached screens that are not listed.
   - Fix: on `consent`, system Back does what the screen's own button does. On CN-2 to CN-4 that is `flow.back()`. On
     CN-1 it is "Not now", which closes the flow and returns to SI-1.
   - The flow lives in `ConsentFlowScreen`, so either expose a `back()` handle or move the flow up into `AppRoot`.
   - Add one Maestro step to `e2e/mobile/STORY-091-consent.yaml`: `pressKey: back` on step 2 shows "Step 1 of 4".
     That needs the qa-lead, because the file is protected.
   - Hurts: every new member, at the moment they are deciding whether to trust the app.

### Non-blocking (fix in this slice; I will check them with the screenshots)
3. **Android CM-6 with no screen lock, `LockScreen.tsx`.** The hint "Use your fingerprint, face or phone PIN" stays under
   a banner that says the phone has no screen lock, and "Unlock" stays the filled main button even though it can't work.
   That makes three buttons, with the useless one first.
   - When `problem === 'no_screen_lock'`: hide the hint, make "Open phone settings" the filled main button, and turn
     "Unlock" into an outlined "Try again".
   - Under "Sign in again with Google" add the sub-line "Removes the saved copy from this phone", the same rule as
     Sign out (CM-5). Today there is no offline copy, but the words must be right when there is.
   - Better still, check `deviceHasScreenLock()` when the lock screen appears, so she is told before her first tap.
   - Hurts: a locked-out older user.
4. **Android Your privacy and Settings rows, `ConsentSettings.tsx` and `SettingsScreen.tsx`.** The "icons" are Unicode
   characters passed into the label (`common.iconLabel`), so they become part of `accessibilityLabel`. TalkBack will read
   something like "heavy multiplication x, Delete my account". Also, "✖" means close or cancel, not delete. Web uses the
   same characters (`.row-delete::before`), correctly hidden from screen readers, but with the same wrong meaning.
   - Fix now: keep the accessible label to the words only, and draw the mark as a separate hidden element.
   - Before release: replace the characters with Material Symbols (`delete`, `policy` or `info`, `arrow_back`, `error`,
     `check`) at the token sizes (24 dp, Calm 32 dp), as `tokens.md` requires. Characters also look different on
     different phones' fonts, and some phones draw them as colour emoji.
   - Hurts: TalkBack users, and anyone who reads ✖ as "close".
5. **Android error titles and banners, `kit.tsx` `ErrorIcon`.** The "!" is a `Text` nested inside the title's `Text`.
   Android merges nested text into one string, so `importantForAccessibility` on it has no effect and TalkBack reads
   "exclamation mark ..." first. Put the icon in a `View` row next to the title or banner text, not inside it.
6. **Android CN-1, `ConsentFlowScreen.tsx`.** "Read how your data is used" (a text button) still comes before
   "Continue". Move it after "Not now", or into the body text (open finding N5 from the first pass). Hurts: the main
   action should be the first button she meets.
7. **Android Settings, `SettingsScreen.tsx` and `LockSettings.tsx`.** The screen has no "Settings" title. Its top line is
   the "Lock the app" section heading, so the screen she opened from "Settings" is announced as "Lock the app". Also,
   "Back" is at the bottom here but at the top on Your privacy and the policy. Fix: add `Title` "Settings" (key
   `settings.title`) and put Back in the same place on every screen. Top, before the title, is the convention. Keep a
   second Back at the end of the long policy page. Hurts: orientation, and consistency.
8. **Android Settings lock row, `LockSettings.tsx`.**
   - The inner `Switch` keeps its own `accessibilityLabel`, so TalkBack may focus the row and the switch separately.
     Hide it with `importantForAccessibility="no-hide-descendants"` on the wrapper.
   - "On"/"Off" use a hard-coded `fontSize: 22`. Use `typeCalm.body`. (Since 20 Dec 2026, option B: `type.body`.)
9. **Both apps, Your privacy loading state.** `HomeBlank` (Android) and `PrivacySettingsPage` (web) show
   "Checking your invite..." (`signin.invite.loading`) while the consent record loads. Wrong words in the wrong place.
   Add `common.loading` "Loading...". Hurts: anyone opening Your privacy.
10. **Web CN-2 tick box, `styles.css` `.check-row input`.** A regression: `1.5em` on an input resolves against the
    browser's 13.33 px input font, so the box is now 20 px, smaller than before (28 px). It still doesn't grow at 200%
    text (`shots2/cn2-text200-640.png`). Fix: `font-size: inherit` on the input and keep `1.5em`, or use `1.75rem`. The
    row is still the click target, so it passes WCAG, but the box is the one thing she must see on this screen.
11. **Web Back buttons** (`.btn-back` on Your privacy and on public pages opened from inside the app). Words only, no
    arrow. Android shows "← Back". Use the same icon-plus-word Back on both (check 4).
12. **Web SI-2 after a failed Google return.** The banner says "Sign-in did not work. Try again." and the button now
    resumes correctly, but it still says "Join". Label it "Try again" when there is saved consent (the key exists).
13. **Android 200% text, `kit.tsx` `Screen`.** The mobile spec says the main button stays pinned at 200% while the text
    scrolls. The build puts buttons in the scrolling text, so on CN-2 at 200% the tick box and "I agree" sit about four
    screens down. I accept that for slice 2 (nothing is covered or clipped), pending the 2.0 screenshots below. I will
    decide on pinning from those.

### Declared deviations
- **No 1280 px two-column layout, no step list:** accepted. The 38rem centred column holds up at 1280.
- **"Download my data" rows left out:** accepted for slice 2, under G25.
- **`/delete-account` is information plus the contact route:** accepted for an internal slice, under G25. But G25
  covers only `consent.family.withdraw`, `policy.choices.c1` and `policy.choices.c3`. Add
  `deleteAccount.body` ("You can change your mind for 7 days") and `deleteAccount.told` ("when you ask, the app shows
  you the date"). Neither is true for a request sent by email. Owner: qa-lead and compliance-reviewer.

### Copy that must wait for compliance's published texts
- 8 placeholders, caught by the release gate: `consent.where.regions` (shown on CN-3, so CN-3 can't ship),
  `privacy.complainBody`, `policy.updated`, `policy.who.body`, `policy.keep.p6`, `policy.choices.complain`,
  `policy.changes.body`, `deleteAccount.ask`.
- True only once STORY-087 and STORY-088 are built (G25, extended as above): `consent.family.withdraw`,
  `policy.choices.c1`, `policy.choices.c3`, `deleteAccount.body`, `deleteAccount.told`.
- The Android CN-3 Gemini Nano sentence stays as written until compliance verifies it (CONSENT.md 8.4).
- Resolved since the first pass: "bin" is now "Trash". `consent.family.joined` is removed, and CN-2 is shorter.

## Consistency (Android vs web)
- Screen IDs, titles, keys and order match.
- Both use the Calm scale on the sign-in and invite screens. (Superseded 20 Dec 2026: both now use the Standard scale there, owner decision option B; see the fourth pass.)
- Both offer "Not now" on a failed invite check.
- Both keep consent after a failed join: Android stays on CN-4; web resumes from SI-2.
- Differences still open: findings 4, 7 and 11.

## Mobile screenshots still needed (from CI's android-qa artefact)
Phone 360 x 640 dp, light theme, at font scale 1.0 unless marked. Marked [2.0] means also at font scale 2.0. Marked
[dark] means also in dark theme.
1. SI-1: idle [2.0] [dark]; "Signing in..."; "You need internet to sign in"; "Sign-in did not work. Try again."
2. SI-10 Use an invite: empty; with "This is not an invite link..." shown.
3. SI-4 This app is invite-only.
4. SI-2: preview shown [2.0]; "Checking your invite..."; "We could not check this invite" with "Try again" and
   "Not now".
5. SI-3: "This invite can't be used" and "You're already in a family" (with the error mark).
6. CN-1 [2.0]; CN-2 unticked with "Tick the box to continue" [2.0] [dark]; CN-2 ticked (tick visible); CN-3 scrolled to
   the end; CN-4; CN-4 showing "Signing in..."; CN-4 with the failure banner after a join error.
7. CN-2 after a system Back press (should show "Step 1 of 4"), once finding 2 is fixed.
8. Privacy policy screen: top, with Back; and the end of the page.
9. Home with "Settings" and "Sign out".
10. Settings: lock Off; lock On; with "Your phone needs a screen lock first" + "Then come back..." +
    "Open phone settings" [2.0]; with "We could not check it was you. Try again."
11. Your privacy: loaded; loading.
12. Lock screen: plain [2.0] [dark]; after a failed check; with no screen lock (banner and both buttons) [2.0].
13. The recents screen while locked, showing a blank thumbnail (FLAG_SECURE).
14. Not a screenshot: android-qa's TalkBack checklist for CN-2 (checkbox announced "not checked" then "checked", reason
    line read as it changes), the Settings lock row (announced once, as a switch with its state), the Your privacy rows
    (no symbol names read), and the SI-3 title (no "exclamation mark").

## Third pass, 19 Dec 2026: diff check of `54f64b9..dc58861`

| Finding | Fix in `dc58861` | State |
|---|---|---|
| 1 (B4) Invite button promised a QR code | "I have an invite link" (`502556f`) | Resolved |
| 2 System Back during consent | `AppRoot.tsx` hands Back to `ConsentFlowScreen` through `backRef`: CN-1 does "Not now", CN-2 to CN-4 go one step back. The protected Maestro flow presses Back on CN-2, expects "Step 1 of 4", and checks the box comes back unticked | Resolved |
| 3 Lock screen with no screen lock | No hint; "Open phone settings" is the filled button; "Try again" and "Sign in again with Google" are outlined; the line "Removes the saved copy from this phone" sits under them. The phone is checked when the lock screen opens, and only a definite "none" counts as no screen lock (`screenLockState`), so an unknown answer never unlocks | Resolved |
| 4 Symbols read aloud, ✖ for delete | `Button` takes a separate `icon`, hidden from TalkBack, and the spoken label is the words. ✖ and `iconLabel` are removed | Resolved (R2 before release) |
| 5 Error mark inside the text | `ErrorIcon` is now a separate element beside the words in `Title` and `Banner` | Resolved |
| 6 Policy link before "Continue" | Now after "Not now" | Resolved |
| 7 Settings title and Back position | `Title` "Settings"; Back at the top on Settings, Your privacy, the policy and Use an invite | Resolved |
| 8 Lock row read twice, hard-coded size | `testID` and the switch role are on the row; the inner `Switch` is hidden from TalkBack; `typeCalm.body` | Resolved |
| 9 "Checking your invite..." on Your privacy | `common.loading` "Loading..." on both apps. The remaining `signin.invite.loading` uses are the invite preview, which is correct | Resolved |
| 10 Web tick box too small | `font-size: inherit`: measured 27 px at 100% text and 54 px at 200% | Resolved |
| 11 Web Back without an arrow | `.btn-back::before` arrow, hidden from screen readers; seen on Your privacy | Resolved |
| 12 Web retry said "Join" | "Try again" when the consent is saved | Resolved |
| 13 Android buttons scroll at 200% | Unchanged by design; decided from the 2.0 screenshots | Pending screenshots |
| G25 | The STORY-091 release-texts test now checks `deleteAccount.body` and `deleteAccount.told` too | Resolved in the test |

### Left open (non-blocking)
- R1. Android CN-4 while the join is running (`AppRoot.tsx`, `backRef`): system Back still steps the flow back while
  `joinBusy` is true, so a failed join can come back on CN-3 without its error banner. Make Back do nothing while busy.
- R2. Release item: the marks are still text symbols (ℹ, !, ✓, ←), and "Delete my account" now has no mark. Before
  release, replace them with Material Symbols (`info` or `policy`, `error`, `check`, `arrow_back`, `delete`) at the token
  sizes, as `tokens.md` requires.
- R3. `docs/testing/RELEASE_GATES.md` G25 still lists only the three consent keys in words. Add `deleteAccount.body` and
  `deleteAccount.told`, so the written gate matches the test (qa-lead).

Copy that must wait for compliance is unchanged from the second pass: the 8 placeholders, the G25 promise keys, and the
Gemini Nano sentence.

## Fourth pass, 20 Dec 2026: owner decision "option B" supersedes the Calm-for-everyone approval

The owner chose option B (20 Dec 2026, "Go with option B") over my recommendation C. Every screen shown before a person
has chosen a look uses the Standard scale (body 18 sp, `type.*`, 56 dp main buttons); the Calm scale applies only after
Calm is chosen at setup (CM-1). This supersedes my earlier approvals of the Calm scale on the pre-choice screens: B5 above,
finding 8's `typeCalm.body`, the "Calm scale" consistency line, and finding 3 of the sign-in spec review
(`reviews/sign-in-and-invites.md`). The owner's decision is fixed; I do not re-open it.

Reviewed: `13b03c8` (code), `f524d7c`, `9a2bb94`, `c774f7f` (specs), on `int/s2` at `af37b3a`. `pnpm typecheck` and
`pnpm lint` pass at `af37b3a`. New Android screenshots (label design-screenshots) were not yet available to me.

Verdict: code APPROVED. Specs: CHANGES NEEDED, 1 item (D1), a one-line doc fix.

| # | Screen | Finding | Hurts | State |
|---|---|---|---|---|
| D1 | Web FS-1, `web/family-setup.md` "Calm Mode on web" | Still says "FS-1 at `type.calm.*` with 64 px buttons, date boxes 64 px high". Mobile FS-1 (`9a2bb94`) now says Standard before a look is chosen. The last Calm-for-everyone line in docs/design; web and mobile disagree (check 4) | The developer who builds FS-1 on web | Blocking for the docs (web designer) |
| D2 | Mobile SI-5 and SI-6, `mobile/sign-in-and-invites.md` | Calls SI-5 and SI-6 pre-choice screens, but a person who chose Calm also sees them (session ended; removed). The web line "a Calm user who lands on SI-5 still sees Standard, because the page is outside the app" is accepted; mobile should say the same, and both should name SI-6 too | Developers (ambiguous for a Calm user) | Non-blocking (both designers) |
| D3 | Both, button labels | Android `Button` uses `type.label` (16 sp); web `.btn` inherits body (18 px). Same token on both: `type.label` per tokens.md 5.2, unless the designers change the token | Consistency | Non-blocking (react-developer) |
| D4 | Both, 56 dp main buttons and fields | No token: `kit.tsx` has a local `MAIN_BUTTON_MIN_HEIGHT = 56`, two more literal 56s on Android and three `56px` on web. Add `size.targetMain: 56` to `packages/ui/src/tokens.ts`, publish `--size-target-main`, replace the six literals, and add the row to tokens.md 6 (`size.target.main`). Follow-up in slice 2, not this PR: pixels do not change, and the screenshots now running stay valid | Drift between apps | Non-blocking, before slice 2 closes |
| D5 | Android `kit.tsx` `BackButton` comment | Still says "64 dp"; it is 56 now | Readers of the code | Non-blocking |
| D6 | `e2e/mobile/STORY-067-accept-invite.yaml`, `STORY-091-consent.yaml` comments | Say "Calm sizes" on the CI emulator. Comment only; protected files (qa-lead) | None | Non-blocking |
| D7 | `docs/OWNER_DECISIONS.md` | Has no entry for the 20 Dec 2026 option B decision that five specs now cite (team lead) | Traceability | Non-blocking |

Checked and passing:
- 48 dp minimum holds: main buttons, fields and the CN-2 tick row are 56; the lock row is 72; web links keep
  `--size-target` (48). Text still follows the phone's font scale and browser zoom to 200%.
- Nothing else in `docs/design`, `apps` or `packages` still says Calm for everyone. `typeCalm`, `targetCalm` and the
  `--type-calm-*` CSS variables stay, for Calm Mode after CM-1.
- Lock screen (CM-6): Standard today, "follows the chosen look" once CM-1 exists. Consistent with tokens.md.
- Consent: first join Standard on both; re-consent and CN-5 to CN-7 in the chosen look on both.
- Public pages: signed-out visitors Standard; a signed-in Calm reader gets Calm. Consistent with web calm-mode.md.
- Mobile screenshots: the list above still applies, now at the Standard scale. Finding 13 (buttons scroll at 200%) is
  decided from those screenshots as before.
