# Design review: Health summary on Home (S5-B8, STORY-028, PR #114)

Design-manager, 23 Dec 2026. First design review of this PR; there is no earlier verdict to compare with.

**Verdict @ 3aee565d1cbf844290d7b8743b1ec78dcf54cf23: CHANGES REQUESTED.** Four Mediums. The cards themselves are good: a doctor can read value, status, range and change in seconds.

## Mediums
1. **"None out of range" with a tick reassures when the app does not know (web and Android, both looks).** `SummaryRegion.tsx`, `summary-out-none`.
   Seen with a person whose only checked value has "No range on report" and whose potassium and TSH, both marked High on the report, still wait to be checked. Home says "None out of range" with a tick at the top; the waiting line comes after the cards. By code, a checked value like "less than 0.5" is not counted either. Hurts anyone who reads the first line and stops. This was my contract (question 7); I correct it here.
   Fix: no icon, and the words **"No High or Low results to show."** (`summary.outNone`). When values wait, `summary-waiting-more` goes directly under this line, before "Latest results". In that case the line also stays after S5-A11.
2. **Calm, web and Android: a weak signal leaves "Needs a connection" with no way on.** `SummaryRegion.tsx`, state `offline`.
   When a read fails but the device still says it is online, Calm shows no "Try again" and no banner, and the automatic retry never starts because the online state does not change. On the web it was still stuck 6 seconds after the connection worked again. Android has the same code. Hurts older people with a poor mobile signal.
   Fix: in Calm, show `summary-retry` (64 high) when the device says it is online. When it says offline, keep today's screen.
3. **Android, both looks: Back from a trend loses the place on Home (by code, not seen on a device).** `apps/mobile/src/summary/SummaryRegion.tsx`, `HomeScreen.tsx`, `CalmShell.tsx`.
   Only TalkBack focus goes to the card; nothing scrolls. A sighted person who opened the tenth card starts again at the top. The web returns to the card.
   Fix: when the card has its layout, scroll it into view once and then set the focus, as Reports does (PR #113, `tryBack`).
4. **Web Calm at phone width: keyboard focus goes behind the bottom tabs.** `styles.css`.
   At 360 x 700, "Add a report" and "Emergency card" have the focus but are fully covered by the tab bar (WCAG 2.2 AA, 2.4.11). In Standard, only 2 of 14 sample points of "Add a report" were visible. The long page makes this happen.
   Fix: `scroll-padding-bottom` on the page equal to the bar height plus `space.4`, as contract section 6 says. With #113, use its two-row height too.

## Lows (a follow-up is fine)
5. A card whose value Trends cannot draw (no stored number or unit) opens "No results for Creatinine (serum) yet". Make that card plain text, not a link. Best done with this PR.
6. At 1280 Standard, the person button is centred over a narrower column and does not line up with the title (starts at 421 px, title at 160 px).
7. Opened from a card, the trend stays when "Trends" is pressed in the bar. The list of tests is reached only through Home.
8. The empty state says "No reports yet" in Standard and "No results yet" in Calm. The contract has one sentence, "No reports yet".
9. In Calm, "Add a report" is above "Emergency card" on the web and below it on Android. The contract has "Emergency card" first. This was there before this PR.
10. Cards do not look pressable. Known from my earlier notes; not a blocker.

**Not from this PR, but fix before the first family build:** Standard Home shows a box with "2 pages" on both platforms. It is a leftover from slice 1 (`home-pages` in both `HomeScreen` files, in protected tests). It means nothing to a person.

## What was checked
- Chromium on the local stack: Standard and Calm, 320, 360, 768 and 1280 px, 100, 130 and 200% text for the main person; selected sizes for the other cases; dark at 360 and 1280. No sideways scroll, no cut text, no small target, axe clean on the whole page. Large text was made by raising the root font size, not by browser zoom.
- States: loading, no reports, reports without values, waiting (owner and viewer), error with retry, lost request, offline after loading.
- Card to trend and back with the button, with the browser's Back and after "Show all": focus and position return to the same card in both looks.
- Long test names, a 56-character person name, a converted value, "Unverified", "Source deleted" and a value with no range all read correctly. No sentence gives a diagnosis or advice. Finding 1 is the only reassurance.
- Android: code only. The STORY-028 unit tests pass at this commit (mobile 48, web 60, core 82).

**Not run:** Android device or emulator, TalkBack or another screen reader, Firefox, WebKit. CI was not checked.

## For `docs/design/contracts/S5-B8.md` (only on the branch of #114)
- Section 1, `summary-out-none`: "No High or Low results to show." No icon.
- Doctor mode (slice 6) uses "None out of range" too (`mobile/doctor-mode.md` point 5): decide it the same way when S6 is built.
- Section 1, `summary-waiting-more`: under the last section; when nothing is High or Low, directly under `summary-out-none`.
- Section 4, offline: in Calm, `summary-retry` shows only while the device says it is online.
- Section 1, `summary-card-<testKey>`: plain text when Trends cannot draw the value.
