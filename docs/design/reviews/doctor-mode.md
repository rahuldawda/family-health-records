# Design review: Doctor Mode (mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/mobile/doctor-mode.md` and `docs/design/web/doctor-mode.md`, against REQ-016 and REQ-017, tokens sections 5 and 8,
STORY-028, 029 and 030, and DISCOVERY_SUMMARY D4.

## Verdict: CHANGES NEEDED (1 blocking, 7 non-blocking)

## Walkthrough: a doctor with 30 seconds (Android)
- 0 to 5 s: the parent taps "Show Doctor" and hands over the phone. The doctor reads, in large type, "Asha, Age 71", "Latest results", "Out of range".
- 5 to 15 s: the first card shows "LDL cholesterol", **142** mg/dL, an up arrow with "High", "Report range under 100 mg/dL", "14 Jun 2026", "Up 12 since 2 Jan 2026". The doctor understands it without help.
- 15 to 25 s: the doctor scrolls past two more cards to "Other key results", then taps the LDL card. DM-2 "LDL cholesterol 2014-2026": a chart with a band, triangles for High, and a direct label.
- 25 to 30 s: to go back, the doctor uses **the Android back gesture**, as every Android user does. The spec does not say what it does (finding 1). If it leaves Doctor Mode, the doctor either reaches the whole family's records (lock off) or gets a lock prompt meant for the parent (lock on).
Content and type pass the 30-second test. The exit does not.

## Findings

### Blocking
1. **Android, DM-1 to DM-3: the system Back gesture and button are not specified.** The spec defines only the on-screen "Back to my app" and "Back". Android's system Back is the main way doctors go back. The spec must say: on DM-2 and DM-3, system Back behaves as the on-screen "Back" (one level up); on DM-1, it behaves exactly as "Back to my app" (under the D4 recommendation, the app lock is required). Swipe-from-edge on DM-1 must not drop the doctor into the family's app. Without this, D4's protection can be bypassed and the doctor's most natural action has undefined behaviour. Hurts: the doctor, and the family's privacy. The web equivalent (browser Back from `/doctor/<person>`) should be stated too (see finding 4).

### Non-blocking
2. **Web, the entry button label.** It is "Doctor Mode" on the web and "Show Doctor" on Android. See tokens-and-navigation, finding 2, and calm-mode, finding 1: use "Show Doctor" on both. The screen title "Doctor Mode" stays.
3. **Android, DM-1 first card at a 1.3x font scale on 360 x 640.** By my estimate the chrome, header and section heading take about 300 dp at 1.0x, and one card about 250 dp. At 1.3x the first value is likely visible, but the full card (range and date) may not be. STORY-030 AC-1 needs "the first value visible without scrolling"; it must be tested on a device. The 1.3x cap (tokens Q5) is approved for Android: 28 sp x 1.3 = 36.4 sp, which is still more than twice the standard body.
4. **Web, D4 options.** Option A (no unlock exists; the session ends after 10 minutes idle) is workable, and B and C are described with their risks. Also state what the browser's Back button does from `/doctor/<person>`. Recommendation: treat it the same as "Back to my app".
5. **Both platforms, DM-2 vs DM-1 back buttons.** "Back" on DM-2 and "Back to my app" on DM-1 sit in the same place. A doctor who taps twice leaves Doctor Mode. That is acceptable with the lock (the phone simply asks for the owner's unlock), but keep the words distinct, as they are now.
6. **Both platforms, the "Unverified" chip in Doctor Mode.** A doctor may not know what "Unverified" means here. It is acceptable for the MVP; consider "Unverified (read by the app, not yet checked)" on first appearance, or an Info line under the section. Wording to be checked with a doctor (tokens Q4 test).
7. **Both platforms, "No range on report" cards.** Their icon and colour are undefined (tokens-and-navigation, finding 1).
8. **Both platforms, local D3 (an "Emergency card" row on DM-1).** Recommended yes. Both options are workable, and the row does not compete with the values (it is at the end).

## Consistency check
The order, copy, keys and sizes (`type.doctor.*`) match. The web has no scale cap (it uses browser zoom), which I approve. The web gives the doctor more cards at a time at 1280 without smaller text. Print is excluded from Doctor Mode on both platforms.

## Accessibility check
Targets are 56 dp/px, the 40 dp status icon sits with the word, each card has a full TalkBack label, focus lands on the name first (web), and Escape does not leave Doctor Mode (web). Pass, subject to finding 3's device test.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier finding 1 resolved)

- **Finding 1 (system Back): resolved.** Android: on DM-2 and DM-3, system Back and the Back gesture (edge swipe included) act as the on-screen "Back"; on DM-1 they act exactly as "Back to my app", through the same app-lock exit. The behaviour under the "no PIN to leave" option is stated as well. Web: browser Back, Alt+Left, the mouse back button and swipe-back step DM-3, then DM-2, then DM-1, and from DM-1 act as "Back to my app". The history entry is replaced so the family's screens cannot be reached by accident, and nothing else (Escape, links, shortcuts) leaves Doctor Mode. This also covers finding 4's request. Re-walk as the doctor: the back gesture now does what the doctor expects, and the parent unlocks to take the phone back. Pass.
- **Finding 2 (button label): resolved.** The web entry is now "Show Doctor".
- **Finding 7 ("No range on report" card): resolved.** It uses the `remove` icon, `status.noRange` colours and the word.
- Findings 3, 5, 6 and 8 stand as non-blocking (the 1.3x first-card fit and the arm's-length test with a doctor are still required on a device).
