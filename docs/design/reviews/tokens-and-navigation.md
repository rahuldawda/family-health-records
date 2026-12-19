# Design review: tokens and navigation (shared by mobile and web)

Reviewer: design-manager. Date: 19 Dec 2026. Slice 0, specs only.
Reviewed: `docs/design/tokens.md` and `docs/design/NAVIGATION.md`, against `.claude/rules/ui.md`, REQ-015 to REQ-019, REQ-027, REQ-028 and REQ-032,
and the token proposals made in the web specs (T-3, T-4, T-5).

## Verdict: CHANGES NEEDED (2 blocking, 9 non-blocking)

## What I checked myself
I recomputed contrast with the WCAG formula for a sample of pairs. My results match Appendix A: onSurface on surface 16.41; onPrimary on primary 7.06; outline vs surfaceContainer 4.19; status.high fg on surface 6.15 and on its container 5.25; inRange fg on surfaceContainer 5.61; series1 on surface 4.62 and on the band 3.92; series2 on the band 4.21; dark onPrimary on primary 7.49; dark high fg on its container 6.61.
I also checked pairs the table does not list, all on `surfaceContainerHigh` (sheets, dialogs, selected rows, snackbar): onSurfaceVariant 7.54, primary 5.66, status.high fg 5.16, status.unverified fg 5.31, outline 3.86; dark outline 4.53. All pass. Add them to section 2.2 and Appendix A.

## Findings

### Blocking
1. **Tokens sections 3 and 4.2 vs NAVIGATION section 2: the "No range on report" status is not defined.** NAVIGATION lists four status words, including `status.noRange` "No range on report", and the specs use it on Home, Doctor Mode, value review and trends. The tokens define only high, low, inRange, unverified and sourceDeleted: no icon, no colour, and no chart marker shape. The chart table gives "In range = circle", so a point from a report with no printed range would be drawn as in range unless a shape is defined. That is misleading to the family and to a doctor, and it breaks the rule that status is shown as icon, colour and word. Add a `status.noRange` token (icon, fg, container, contrast figures) and a marker shape distinct from the circle and the triangles, or explicitly rule that the state shows the word only, with a neutral marker that is not a circle. Then update the trend and Doctor Mode specs. Hurts: the doctor with 30 seconds, and every reader of a chart.
2. **NAVIGATION rule 10 and the glossary row "Show Doctor (Android), Doctor Mode (web button and settings)": the main action has two names.** REQ-027 names the Calm button "Show Doctor", and check 4 of my role requires the same names on mobile and web. Splitting the label by platform, based on STORY-029 AC-2's wording, breaks both. Use "Show Doctor" as the button on both platforms and "Doctor Mode" as the screen name on both. Ask the requirements-analyst to update STORY-029 AC-2. Hurts: a parent who uses both, and the caregiver teaching them.

### Non-blocking
3. **Local decision numbers.** NAVIGATION rule 3 says "pending decision D2" for Move to Trash. DISCOVERY_SUMMARY D2 is the schedule watchdog; the trash question is D11 (plus the old STORY-081 note, which is now resolved). Flow specs also use local D1 to Dn numbers that collide with DISCOVERY_SUMMARY numbers. Cite DISCOVERY_SUMMARY numbers wherever the owner decides. Hurts: the team lead and the owner.
4. **Section 4: Home in Standard mode mentions an "Insurance policies" card that no Home region order includes.** See secondary-screens, finding 1. My ruling: remove it.
5. **Tokens Q1 (dynamic colour off), Q2 (Western digits), Q6 (12-hour time).** Approved as recommended.
6. **Tokens Q5 (Doctor Mode caps extra scale at 1.3x on Android).** Approved: 28 sp x 1.3 = 36.4 sp, still more than twice the 18 sp body, so a user who needs large text still gets it. The web has no cap, which I approve.
7. **Tokens Q7 (series1 on the band 3.92:1).** Keep it. It passes 1.4.11 (3:1), and the direct label, pattern and shape carry identity.
8. **Tokens Q3 and Q4 (colour-blind check by family members; Doctor sizes at arm's length).** Both must happen before slice 1 builds the chips and Doctor Mode. The simulation constants are UNVERIFIED, so this human check is the real gate.
9. **Web token proposals.** T-3 print tokens: approved, with the disclaimer at body size (visit-summary, finding 1). T-4 `size.target.pointer` 40: approved for table rows in Standard at 768 px and up only, never in Calm and never for buttons. T-5 chart sizes: approved. The mobile-designer adds all three to the tokens, so the two apps do not fork.
10. **Material Symbols names, the reduce-motion API, `en-IN` output and the font licence** are all marked UNVERIFIED with an owner named to check them at build time. Acceptable for slice 0; they are build-time checks, not design gaps.
11. **NAVIGATION section 5 (Calm depth map).** Every route is at most three levels. Calm's level 3 includes Settings, then Trash, then Restore, which is within the limit. Approved.

## Consistency check
The token names map one to one to Android (`AppTokens`, camelCase) and to the web (kebab-case custom properties). Both apps use the same type scale in sp = px, and the same status triple, chart encodings, glossary and screen registry. The only name split is finding 2.

## Rules check (`.claude/rules/ui.md`)
- Body 18 sp, 16 sp minimum: yes.
- One main action per screen: yes (NAVIGATION rule 2).
- Every icon labelled: yes (no icon-only buttons).
- Tap alternatives for gestures: yes.
- Undo instead of confirm: yes, with three named exceptions.
- Status as icon, colour and word: yes, except finding 1.
- i18n keys: yes.
- WCAG 2.2 AA (contrast, 2.4.11, 2.5.8, 1.4.4): yes.
- Material 3 with restraint (one accent, tonal elevation, no dynamic colour): yes.

---

## Re-review, 19 Dec 2026 (second pass, after the designers' revisions)

### New verdict: APPROVE (0 blocking; earlier findings 1 and 2 resolved; 1 new non-blocking)

- **Finding 1 (`status.noRange`): resolved.** The tokens now define `status.noRange` as the word "No range on report", the icon `remove` (a dash, distinct from tick and question mark), the colours light fg #6B5200, container #EFE6C8, onContainer #2E2300, with dark equivalents, and the chart marker as a 14 dp diamond (hollow if unverified, never a circle, no band). I recomputed the contrast myself and it matches the stated figures: fg on surface 7.10 / 11.97 (light / dark), on surfaceContainer 6.45 / 10.61, onContainer on container 12.40 / 8.92, fg on its container 5.94 / 6.88. All pass 4.5:1. The mobile trends legend and markers and the Doctor Mode cards use it; the web trends spec refers to it.
- **Finding 2 (two names for the main action): resolved.** NAVIGATION rule 10 and the glossary now say "Show Doctor" is the button on both platforms and "Doctor Mode" is the screen. STORY-029 AC-2's wording is assigned to the requirements-analyst (team-lead follow-up).
- New, non-blocking:
  - N1. The diamond is filled in the `status.noRange` colour, not the series colour, unlike every other marker. On a chart with several tests, a diamond's test is identified only by the line it sits on and the tooltip. That is acceptable, because the direct labels and patterns remain. Alternative for the mobile-designer to consider: a series-colour diamond with a `status.noRange` outline. Also re-run Appendix A with the new colours, including the colour-blind pairs against the other status colours (the tokens note asks for this).
- Findings 3 to 11 stand as non-blocking.
