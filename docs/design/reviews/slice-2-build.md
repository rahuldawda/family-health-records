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

## Verdict: CHANGES NEEDED (1 blocking, 13 non-blocking)

Update after writing: B4 landed in `502556f` ("I have an invite link"), so finding 1 is resolved.
The verdict becomes APPROVE once finding 2 lands and the mobile screenshots listed at the end match this code.
That fix then needs only a diff check, not a full review.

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
| B5 | Web sign-in pages not at the Calm scale | Resolved. `.page-calm` gives 22 px text and 64 px targets on SI-1, SI-2, sign-in-again, SI-3 and SI-4. Confirmed in the screenshots |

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
   - "On"/"Off" use a hard-coded `fontSize: 22`. Use `typeCalm.body`.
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
- Both use the Calm scale on the sign-in and invite screens.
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
