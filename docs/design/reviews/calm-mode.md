# Design review: Calm Mode, Home, Settings, lock, shell (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/calm-mode.md` and `docs/design/web/calm-mode.md` (including the web-wide rules W-1 to W-6), against REQ-027, REQ-028,
NAVIGATION sections 4 to 8, tokens sections 5 to 8, and STORY-072, 073, 078 and 089.

## Verdict: CHANGES NEEDED (1 blocking, 8 non-blocking)

## Walkthrough: a 70-year-old on her first day in Calm Mode (Android)
1. CM-1: two large cards, each with a picture and the word "Selected" plus a tick when chosen. No default. She picks "Calm (simple, large)" and taps "Continue". Clear.
2. CM-2 "Lock the app?": she taps "Turn on lock" and the fingerprint prompt appears. Clear.
3. Home: her name, "Out of range" cards with large values, an arrow, a colour and the word "High", "Report range 150 to 199 mg/dL", the date, and "Up 12 since 14 Jun 2026". "Show Doctor" is pinned above three labelled tabs. She can read it and knows what to press at the doctor's.
4. To switch looks: "Settings" (icon plus word, top right), then "How the app looks". Two taps, which meets STORY-072 AC-5.
5. She opens Settings to "see what is there": every row is 72 dp with icon and words. "Sign out" acts at once but carries the sub-line "Removes the saved copy from this phone". Recovery is possible because Google signs her straight back in. That is acceptable.

## Findings

### Blocking
1. **Web, Calm shell and Home (the main button label).** REQ-027 names the Calm button "Show Doctor". The web Calm shell labels it "Doctor Mode" (W-6, NAVIGATION rule 10). A parent who uses both the phone and the laptop, or who is told "press Show Doctor", meets two names for the one main action. That breaks REQ-027 and the rule that mobile and web use the same names. Label the button "Show Doctor" on the web too. The screen it opens is titled "Doctor Mode" on both platforms. STORY-029 AC-2 needs the matching wording change, which goes to the requirements-analyst. The source of this rule is in NAVIGATION (see tokens-and-navigation, finding 2). Hurts: the 70-year-old, and the consistency rule.

### Non-blocking
2. **Mobile vs web, Home focus order.** Mobile: "top bar, person button, content ..., Show Doctor, tabs". Web proposal: the pinned button comes first in the DOM, right after the person button. I approve the web proposal for both platforms, because the main action should be reached within two moves. Mobile must update its focus order to match. Hurts: TalkBack and keyboard users.
3. **Both platforms, chrome at 200% (mobile D4, web below 480 px height).** At 360 x 640 dp and 200% font, the fixed chrome reaches about 300 dp. The proposals (unpin "Show Doctor" into the content on Reports and Trends on Android; unpin below 480 px height on the web) are both workable. Approved for a device and browser test. The two rules differ only in their trigger; keep the content position the same (top of content, first after the person button).
4. **Mobile, CM-5.** The Trash sentence reads as an unresolved note ("Trash is in Settings in Calm? Story says ..."). The conclusion (a "Trash" row in Calm Settings) is correct and matches NAVIGATION and the web. Rewrite it as a plain statement.
5. **Web, W-3 / T-4 proposal (`size.target.pointer` 40 for table rows at 768 and up).** Approved only for rows inside tables in Standard mode at 768 px and up. It never applies in Calm or to buttons, and 48 stays the default. The mobile-designer adds it to the tokens.
6. **Web, W-4 snackbar 15 s.** Approved: it pauses on hover and focus, and the message is a live region. The mobile value of 8 s (15 s with TalkBack) stays.
7. **Both platforms, CM-3 Calm Home.** "Print visit summary" is a text link at the very end of the page. That is acceptable, because it is a secondary task usually done by the caregiver. Keep it a 48 dp target at least.
8. **Mobile, CM-6 and D1 (Doctor Mode lock, DISCOVERY_SUMMARY D4).** Both options are workable on the lock screen as drawn.
9. **Both platforms, update banner.** It shows at most once a day, has one "Download" button (64 dp in Calm) and "Not now". Approved.

## Consistency check
The tab names, order and icons match NAVIGATION on both platforms. The web keeps `m.calm.*` keys and differs only in the justified places (no lock, no offline copy, no update banner), apart from finding 1.

## Accessibility check
The tabs are 72 dp with 32 dp icons and words; selection is shown by a pill plus "selected"; status is the full triple; there are no gesture-only actions; reduced motion is respected; the web shell has a skip link, landmarks, focus on the `h1` when the route changes, and no single-key shortcuts. Pass, subject to finding 3's device test.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier finding 1 resolved)

- **Finding 1 (button label): resolved.** NAVIGATION rule 10, the glossary, web W-6 and the web Calm shell (360, 768 and the 200% rule) all say "Show Doctor". The screen it opens is "Doctor Mode" on both platforms. The requirements-analyst still has to change STORY-029 AC-2's wording; that is a team-lead follow-up.
- **Finding 2 (focus order): resolved.** Mobile now gives "top bar, person button, Show Doctor, content, tabs", and NAVIGATION section 4 records the same order for Standard and Calm.
- Findings 3 to 9 stand as non-blocking (the 200% chrome device and browser test is still required before build).
