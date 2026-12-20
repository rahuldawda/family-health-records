# Design tokens (shared by Android and web)

Owner: mobile-designer. Status: DRAFT for design-manager review, slice 0. Date: 19 Dec 2026.
Consumers: `packages/ui` (react-developer), the Android theme (android-developer), and the web
specs in `docs/design/web/` (web-designer). Propose changes to the mobile-designer; do not fork.

Scope: PRD REQ-015 to REQ-019, REQ-027, REQ-028 and REQ-032. Rules come from the repo's UI rules
(70-year-old first-time user, doctor with 30 seconds, status = icon + colour + word, WCAG 2.2 AA,
Material 3 with Apple-style restraint, every string through i18n).

## 0. How to read this file

- Names are written once, in dot form, and both apps use them verbatim:
  - Android: dot becomes camelCase on an `AppTokens` object (`color.onSurface` becomes `AppTokens.color.onSurface`). Roles that exist in Material 3's `ColorScheme` (surface, onSurface, primary, error, ...) map straight onto the field of the same name.
  - Web: dot becomes a CSS custom property in kebab-case (`color.onSurface` becomes `--color-on-surface`).
- Every hex value was run through the WCAG formula (Appendix A). Each ratio stated here is copied from
  that output. Re-run the script if any hex changes.
- "Decided" here means the mobile-designer's proposal, pending design-manager approval. Items that
  need a decision are in section 12.
- External facts carry a source number [S1] to [S13], listed in section 13 with URL and access date.
  Anything I could not verify is marked UNVERIFIED.

## 1. Principles that drive the tokens

1. Information is never carried by colour alone [S1]. Status = icon + colour + word. Chart series = colour + direct label + line pattern. Android's own guidance says the same [S9].
2. Text is at least 4.5:1 against its background; UI boundaries, icons and chart marks at least 3:1 [S2, S3]. This palette aims higher (most text pairs 6:1 or more) because the main user is old and reads in sunlight.
3. Smallest text anywhere is 16 sp. Body is 18 sp. Text follows the system font scale up to 200% without loss of content [S4].
4. Restraint: warm neutral surfaces, one blue-teal accent, no gradients, no decorative colour. Colour is kept for meaning (status, chart series).

## 2. Colour roles

Names follow Material 3 role names [S9]. Two palettes: `light` and `dark`. The app follows the system
setting by default; the user can force either in settings. Dynamic colour (Android 12+ wallpaper
colours) is OFF: status and chart colours were checked against these exact surfaces, and
wallpaper-derived colours would void those checks. This is my reason; dynamic colour is optional in M3 [S9].

### 2.1 Core roles

| Token | Light | Dark | Use |
|---|---|---|---|
| color.surface | #FBFAF7 | #121316 | Screen background and chart background |
| color.onSurface | #1C1B1F | #E5E2E6 | Primary text and icons |
| color.onSurfaceVariant | #48454E | #C9C5CE | Secondary text (still body size) |
| color.surfaceContainer | #F1EFEA | #1E1F23 | Cards, list rows |
| color.surfaceContainerHigh | #E9E6E0 | #292A2F | Sheets, selected rows, dialogs, snackbar |
| color.primary | #1F5F7A | #8CCDE8 | Main action, links, focus ring, selected tab |
| color.onPrimary | #FFFFFF | #003548 | Text on primary |
| color.primaryContainer | #CFE8F3 | #134B62 | Selected tab pill, info banners |
| color.onPrimaryContainer | #0B3141 | #CFE8F3 | Text on primaryContainer |
| color.secondary | #47606D | #B2CBD8 | Secondary buttons, quieter accents |
| color.onSecondary | #FFFFFF | #1B333F | Text on secondary |
| color.secondaryContainer | #D5E4EC | #304A56 | Selected filter chips |
| color.onSecondaryContainer | #0E1F27 | #D5E4EC | Text on secondaryContainer |
| color.error | #B3261E | #FFB4AB | System errors (upload failed, sign-in failed) |
| color.onError | #FFFFFF | #690005 | Text on error |
| color.errorContainer | #F9DEDC | #93000A | Error banners |
| color.onErrorContainer | #410E0B | #FFDAD6 | Text on errorContainer |
| color.outline | #767079 | #948F99 | Borders of inputs, buttons, cards that must be found (3:1) |
| color.outlineVariant | #CAC4D0 | #49454F | Decorative dividers and gridlines only. Never for a boundary a user needs to find. Not contrast-checked because it carries no information. |
| color.scrim | #000000 at 40% | #000000 at 60% | Behind dialogs |

`error` is for system errors. It is NOT the colour of a high lab value: a high value is not a failure,
and the status tokens (section 3) use orange for high, so a high result does not look like an error.
`tertiary` is not used in v1; do not add one.

### 2.2 Contrast of every text/background pair (copied from Appendix A)

| Pair | Light | Dark | Need |
|---|---|---|---|
| onSurface on surface | 16.41 | 14.47 | 4.5 |
| onSurfaceVariant on surface | 8.99 | 10.93 | 4.5 |
| onSurface on surfaceContainer | 14.91 | 12.82 | 4.5 |
| onSurfaceVariant on surfaceContainer | 8.17 | 9.69 | 4.5 |
| onSurface on surfaceContainerHigh | 13.75 | 11.15 | 4.5 |
| onPrimary on primary | 7.06 | 7.49 | 4.5 |
| onPrimaryContainer on primaryContainer | 10.78 | 7.46 | 4.5 |
| onSecondary on secondary | 6.64 | 7.81 | 4.5 |
| onSecondaryContainer on secondaryContainer | 12.97 | 7.21 | 4.5 |
| onError on error | 6.54 | 7.72 | 4.5 |
| onErrorContainer on errorContainer | 12.77 | 7.24 | 4.5 |
| primary (link text) on surface | 6.76 | 10.63 | 4.5 |
| secondary on surface | 6.36 | 10.99 | 4.5 |
| error (text) on surface | 6.26 | 10.94 | 4.5 |
| outline vs surface (non-text) | 4.61 | 5.88 | 3 |
| outline vs surfaceContainer (non-text) | 4.19 | 5.21 | 3 |
| primary vs surface (non-text: focus ring, active icon) | 6.76 | 10.63 | 3 |

All pass; the script printed 0 FAIL lines. Disabled controls are exempt from WCAG contrast, but here a
disabled control is shown at 60% opacity AND always has a visible reason line beneath it ("Add a name
first"); it is never silently greyed.

## 3. Status tokens (REQ-028)

Every place a lab value shows a status uses the full triple: icon, colour, word, beside the report's own
reference range. The word is the localised string key `status.<name>`. The icon is hidden from screen
readers (`contentDescription = null`) because the word is read out.

| Status | Word (en) | Icon (Material Symbols name) | Why this icon |
|---|---|---|---|
| status.high | High | arrow_upward | Direction says "above range" without colour |
| status.low | Low | arrow_downward | Direction says "below range" |
| status.inRange | In range | check_circle | Closed round tick = fine |
| status.unverified | Unverified | help | Question mark = needs checking |
| status.sourceDeleted | Source deleted | link_off | Broken link = original file is gone |
| status.noRange | No range on report | remove | A dash = there is no range to compare with. Distinct from the tick (in range) and from the question mark (unverified). Never shown as in range |

I did not fetch the icon catalogue; the names are from my knowledge of Material Symbols. UNVERIFIED:
react-developer confirms each name exists at build time (https://fonts.google.com/icons). Icons are
24 dp (Calm 32 dp, Doctor 40 dp), drawn in the status foreground colour, always next to the word, never alone.

Colour tokens (fg = icon and word colour on `surface` or `surfaceContainer`; container = chip
background; onContainer = text on a chip):

| Token | Light fg | Light container | Light onContainer | Dark fg | Dark container | Dark onContainer |
|---|---|---|---|---|---|---|
| status.high | #A83A00 | #FFE3D3 | #4A1A00 | #FFA878 | #5C2200 | #FFE3D3 |
| status.low | #1D4F9C | #DCE7FA | #0B2347 | #9CC3FF | #0F3470 | #DCE7FA |
| status.inRange | #146C43 | #D6F0E0 | #06301D | #7FD8A5 | #0B4A2B | #D6F0E0 |
| status.unverified | #5C5C66 | #E8E8EE | #24242B | #BFBFCC | #3A3A44 | #E8E8EE |
| status.sourceDeleted | #8A2A6A | #F8E0EE | #47102F | #F2A6D4 | #5E1C45 | #F8E0EE |
| status.noRange | #6B5200 | #EFE6C8 | #2E2300 | #E3CF85 | #4A3D0F | #F3EBC9 |

Contrast (Appendix A), order high / low / in range / unverified / source deleted (the sixth state, no range, is listed after the table):

| Pair | Light | Dark |
|---|---|---|
| fg on surface | 6.15 / 7.59 / 6.18 / 6.33 / 7.68 | 9.84 / 10.32 / 10.85 / 10.21 / 9.89 |
| fg on surfaceContainer | 5.59 / 6.89 / 5.61 / 5.75 / 6.98 | 8.72 / 9.14 / 9.62 / 9.05 / 8.77 |
| onContainer on container | 11.94 / 12.52 / 12.01 / 12.63 / 12.21 | 10.20 / 9.66 / 8.58 / 9.21 / 9.77 |
| fg on its own container | 5.25 / 6.36 / 5.34 / 5.42 / 6.45 | 6.61 / 6.68 / 6.05 / 6.18 / 6.47 |

status.noRange (computed with the same WCAG formula on 19 Dec 2026): fg on surface 7.10 light / 11.97 dark; fg on surfaceContainer 6.45 / 10.61; onContainer on container 12.40 / 8.92; fg on its own container 5.94 / 6.88; container vs surface 1.20 / 1.74. The Appendix A script should be re-run to include it.

All at least 4.5:1. The chip container versus the surface is only 1.16 to 1.81:1; that is acceptable
because the chip is never the only carrier of meaning (icon and word sit inside it), and a chip on a
similar-tone surface gets a 1 dp `color.outline` border (3:1).

### Colour-blind check: how, and what it showed

Method: I simulated deuteranopia, protanopia and tritanopia on the five foreground colours with the
Machado et al. (2009) 3x3 matrices (full severity) in linear RGB, converted to CIELAB and took the CIE76
colour difference (dE) for each pair (Appendix A). The matrix constants were typed from memory of the
published values and I did not fetch the paper, so the simulation constants are UNVERIFIED. Working rule:
dE under about 20 means "could be confused on colour alone".

Result:
- The two clinically critical states are safe: High (orange) versus Low (blue) is dE 101 deuteranopia,
  87 protanopia, 92 tritanopia (light). High is orange, not red, to stay away from the classic
  red/green failure.
- Weaker pairs (dE under 20 in at least one simulation): high vs in range (dark, protanopia 15; light
  protanopia 23 is borderline), low vs in range (tritanopia 15 light, 14 dark), low vs source deleted
  (dark, protanopia 15), in range vs unverified (light, deuteranopia 19), unverified vs source deleted
  (deuteranopia 6 light, 2 dark), high vs source deleted (dark, tritanopia 12).
- Why this is acceptable: in every weak pair the icon shape and the word differ (arrow up, arrow down,
  tick, question mark, broken link), so colour is the third cue and never the only one, which is what
  WCAG 1.4.1 requires [S1]. Chart markers add a shape change (section 4). Still, two family members with
  colour-vision deficiency should look at the chips before slice 1 builds them (Q3).

## 4. Chart tokens (REQ-015, REQ-032)

Chart background is `color.surface` (the same colour all series ratios were measured against). Text on
charts (axis labels, direct labels) is `color.onSurface`, 16 sp minimum (Calm 20 sp, Doctor 24 sp).

### 4.1 Series colours

One colour per marker series (marker = lab test, e.g. LDL). Eight are defined. The default chart shows
at most four series at once; more only when the user adds them (reason: the CVD check below shows some
pairs are close).

| Token | Light | Dark | Contrast vs surface, light / dark |
|---|---|---|---|
| chart.series1 | #B3590D | #F5A33B | 4.62 / 9.01 |
| chart.series2 | #0072B2 | #56B4E9 | 4.97 / 8.05 |
| chart.series3 | #00785A | #4DD0A8 | 5.25 / 9.65 |
| chart.series4 | #B0428A | #F29AD0 | 5.04 / 9.12 |
| chart.series5 | #6A5A00 | #E6D84A | 6.54 / 12.64 |
| chart.series6 | #C62828 | #FF8A80 | 5.39 / 8.14 |
| chart.series7 | #5B5FC7 | #A9ADFF | 5.15 / 8.94 |
| chart.series8 | #3E3E3E | #D0D0D0 | 10.25 / 12.04 |

All at least 4.5:1 on the chart background. They also cross the shaded reference band: against the band
the lowest are series1 light 3.92 and series2 light 4.21; all others at least 4.37 light, 5.34 dark
(Appendix A), so every series is at least 3:1 on every background it touches, as WCAG 1.4.11 requires for
graphics [S3]. Text is never set in a series colour; direct labels use `onSurface` with a small swatch.

The series hues follow the idea of the Okabe-Ito colour-blind-friendly palette (orange, sky blue, bluish
green, and so on), but each value was darkened (light mode) or lightened (dark mode) to clear 4.5:1, so
they are not the published hex values. The Okabe-Ito origin is stated from memory (UNVERIFIED); the
contrast figures are measured.

CVD finding (Appendix A, "series pairwise"): some pairs are close under simulation (lowest minimum dE:
light s1-s5 7, s5-s6 9, s1-s6 10; dark s2-s7 6). So colour never identifies a series alone:
1. A direct label at the end of each line (series name in `onSurface`, with a swatch). No legend-only identification.
2. A line pattern per series: series1 solid, series2 dashed (8 dp dash, 4 dp gap), series3 dotted
   (2 dp dash, 4 dp gap), series4 dash-dot; series 5 to 8 repeat solid, dashed, dotted, dash-dot.
3. Line width 3 dp (web 3 px).
4. The first four colours are the most distinct (orange, blue, green, magenta); 5 to 8 appear only when the user adds more than four.

### 4.2 Reference band, point shapes and states

| Token | Light | Dark | Rule |
|---|---|---|---|
| chart.band.fill | #DDEBE3 | #1F3A2E | The report's own reference range, shaded. Decorative fill (1.18 / 1.51 vs surface), so always paired with the edge and the label |
| chart.band.edge | = color.outline | = color.outline | 1 dp dashed lines at the low and high limits; 4.61 / 5.88 vs surface (3:1 needed) |
| chart.band.label | = color.onSurfaceVariant | same | Text on the chart, e.g. "Reference range 150 to 199 mg/dL" |
| chart.grid | = color.outlineVariant | same | Decorative gridlines, 1 dp |

If the report's range changed between reports, the band is drawn per report as steps, each step labelled
with its date. If a report has no range, no band is drawn and the label says "No reference range on report".

Point markers are at least 12 dp wide, each with a 48 dp invisible touch target:

| State | Shape | Fill | Extra |
|---|---|---|---|
| In range | Circle | Series colour, solid | none |
| High | Triangle pointing up | Series colour, solid | 2 dp ring in `color.surface` so it stands off the line |
| Low | Triangle pointing down | Series colour, solid | same ring |
| No range on report | Diamond (square turned 45 degrees), 14 dp | `status.noRange` fg, solid | No band is drawn behind it; the words "No range on report" in the tooltip, list and accessibility label. Never a circle, so it cannot be read as in range. If also unverified: hollow diamond |
| Unverified | Same shape as its range state | HOLLOW: fill = chart background, 2 dp series-colour outline | Line segment into the point is dashed; `help` icon in tooltip and row |
| Source deleted | Same shape as its range state | Same as its range state (the value is confirmed, REQ-032) | A 16 dp `link_off` badge at the marker's top right, plus the words "Source deleted" in the tooltip, the point list and the accessibility label |

A point with no printed range is a diamond, so it differs from in range, high and low by shape too. Out of range differs from in range by shape (triangle vs circle) and not only by position or colour;
unverified differs from confirmed by hollow vs solid. A hollow up-triangle means "unverified and high".

Several results on the same date are all shown: points on one date are offset horizontally by 8 dp each,
not joined by a line, and a tap on the stack opens a list of every result.

Accessibility alternative (required): every chart has a "Show as list" button that shows the same points
as a table (date, value, unit, status word). Screen readers read the table, not the canvas. A one-line
text summary sits above the chart, e.g. "LDL: 6 results, latest 142 mg/dL, High".

## 5. Typography

### 5.1 Font family

- Latin: Noto Sans. Devanagari (Hindi, v1.1): Noto Sans Devanagari. Both belong to the Noto project,
  whose repositories are licensed under the SIL Open Font License 1.1 [S7, S8]; the OFL allows free
  bundling in software, including commercial, if the licence text and copyright notice travel with each
  copy [S10]. This fits the $0 budget.
- Why not Roboto, the Material 3 default [S11]: Roboto has no Devanagari, so Hindi would fall back to a
  different design mid-line. Noto Sans and Noto Sans Devanagari are designed to sit together, so mixed
  English and Hindi lines look consistent.
- Verification limits: the notofonts GitHub pages say the Devanagari and the Latin-Greek-Cyrillic
  repositories are under OFL 1.1 [S7, S8], but neither page I retrieved names "Noto Sans" itself, and
  the Google Fonts licence page returned only a title [S12]. UNVERIFIED: that the exact files we ship carry
  the OFL. The react-developer must read the OFL.txt in the downloaded files and ship it in
  `packages/ui` and on the app's licences screen.
- Bundle the fonts (no runtime network fetch: offline use, and no third-party request that reveals the app
  was opened). Weights 400, 500, 700 only.
- Numerals: always Western digits 0 to 9 (section 9). Use tabular figures (`font-variant-numeric:
  tabular-nums`) for lab values.

### 5.2 Scale

Android uses sp. On web 1 sp = 1 CSS px at the browser's default size; rem = px / 16. The web root
font size stays at the browser default (never set `px` on `html`) so the user's browser text-size
setting scales everything. Android follows the system font scale; layouts must not clip at 200% [S4].

Standard scale:

| Token | sp = px | rem | Line height sp | Weight | Use |
|---|---|---|---|---|---|
| type.body | 18 | 1.125 | 28 | 400 | All body text, list rows |
| type.bodySmall | 16 | 1.000 | 24 | 400 | Smallest allowed: captions, dates, units |
| type.label | 16 | 1.000 | 24 | 500 | Buttons, chips, tab labels |
| type.title | 22 | 1.375 | 30 | 500 | Card titles |
| type.titleLarge | 26 | 1.625 | 34 | 500 | Screen titles |
| type.headline | 32 | 2.000 | 40 | 700 | Section headline, big status words |
| type.value | 36 | 2.250 | 44 | 700 | A lab value in the summary |

Which scale applies: every screen shown before a person has chosen a look (sign-in, invite, first-join consent, lock screen today) uses the Standard scale (body 18 sp, 56 dp main buttons). The Calm scale applies only once Calm is chosen at setup. Owner decision, 20 Dec 2026, option B.

Calm Mode scale (REQ-027; chosen at setup; one step larger throughout):

| Token | sp = px | rem | Line height sp | Weight |
|---|---|---|---|---|
| type.calm.body | 22 | 1.375 | 32 | 400 |
| type.calm.bodySmall | 20 | 1.250 | 28 | 400 |
| type.calm.label | 20 | 1.250 | 28 | 500 |
| type.calm.title | 26 | 1.625 | 34 | 500 |
| type.calm.titleLarge | 30 | 1.875 | 38 | 500 |
| type.calm.headline | 36 | 2.250 | 44 | 700 |
| type.calm.value | 44 | 2.750 | 52 | 700 |

Doctor Mode scale (REQ-016, REQ-017: "readable at arm's length"):

| Token | sp = px | rem | Line height sp | Weight |
|---|---|---|---|---|
| type.doctor.body | 28 | 1.750 | 40 | 400 |
| type.doctor.label | 24 | 1.500 | 32 | 500 |
| type.doctor.title | 32 | 2.000 | 44 | 700 |
| type.doctor.headline | 40 | 2.500 | 52 | 700 |
| type.doctor.value | 56 | 3.500 | 64 | 700 |

Why these Doctor Mode sizes (my estimate, not a cited standard; the distances are assumptions I could not
source): a phone is read at about 30 to 40 cm and arm's length is about 60 to 70 cm, roughly 1.8 times as
far. To keep the same visual angle, text must be about 1.8 times as big: 18 sp x 1.8 is about 32 sp. I chose
28 sp for body and 56 sp for the key values as a compromise, because a 360 dp wide screen fits only about
16 to 18 characters of 28 sp text per line and one patient's summary (five to eight key values) should fit
with little scrolling. To be tested at arm's length with a real doctor (Q4).

Rules:
- Android sizes are `sp`, so system font scaling applies. Doctor Mode caps the extra system scale at 1.3x
  so content still fits (Q5). Standard and Calm Mode are not capped.
- Web body max line length about 60 characters (`max-width: 38rem`).
- Letter-spacing 0 for body. No all-caps text (harder to read and to translate). No italics for values.
- Body line height is at least 1.5 times the size (our readability rule, not a WCAG pass criterion).

## 6. Spacing, shape, elevation, touch targets, focus

Spacing (dp on Android = CSS px on web; base unit 4):

| Token | Value | Typical use |
|---|---|---|
| space.1 | 4 | Icon-to-text gap in a chip |
| space.2 | 8 | Minimum gap between two touch targets |
| space.3 | 12 | Inside small cards |
| space.4 | 16 | Screen side padding, card padding |
| space.5 | 24 | Between sections |
| space.6 | 32 | Around the one main action |
| space.7 | 48 | Large separations, bottom bar padding |
| space.8 | 64 | Web page gutters at 1280 px |

Radius: radius.xs 4, radius.sm 8, radius.md 12 (cards), radius.lg 16 (sheets, Calm buttons), radius.xl 24,
radius.full 999 (chips, pills). These follow the M3 shape scale values in the Compose sample (4, 8, 12,
16, 24 dp) [S11].

Elevation: M3 expresses elevation mainly with tonal surface colours rather than shadows [S11]. Layers
here are separated by tone: card = `surfaceContainer`, sheet and dialog = `surfaceContainerHigh`. One
shadow only, `elevation.dialog` = 6 dp equivalent, for modals. The 6 dp figure is my choice (UNVERIFIED
against the M3 elevation spec, whose page did not load); it is decorative because tone and border already separate layers.

Touch targets: at least 48 x 48 dp for anything tappable, at least 8 dp between targets; this is Android's
own guidance (about 9 mm physical size) [S5]. On web the same minimum applies to touch layouts (below
768 px). The WCAG 2.2 AA floor is 24 x 24 CSS px [S6]; we choose 48 because of our users. Calm Mode
primary buttons are 64 dp high (`size.target.calm` = 64); "Show Doctor" is 72 dp high and full width.

Icons: 24 dp standard, 32 dp Calm, 40 dp Doctor. Every icon has a visible text label next to it, including
app bar icons; icon-only buttons are not allowed.

Focus ring (web, and Android with hardware keyboard or switch access):

| Token | Value |
|---|---|
| focus.color | `color.primary` (6.76 vs surface light, 10.63 dark; 3:1 needed) |
| focus.width | 3 px |
| focus.offset | 2 px, with a 1 px `color.surface` gap between element and ring so it shows on any fill |
| focus.style | solid, follows the element's radius; use `:focus-visible`, never remove the outline |

This also satisfies the stricter AAA criterion 2.4.13 Focus Appearance (ring at least 2 px thick, 3:1
between focused and unfocused states) [S6]. A focused element must not be entirely hidden by a sticky
header or bottom bar (2.4.11, AA, new in 2.2 [S6]): use `scroll-padding-top` equal to the header height
on web, and keep the bottom action bar out of scrolling content on Android.

### 6.1 Additional size tokens (web proposals T-4 and T-5, approved by design-manager)

| Token | Value | Rule |
|---|---|---|
| size.target.main | 56 (dp, px) | Main button and input height in Standard mode, which includes every screen shown before a look is chosen (OD-023). Code token `size.targetMain`, to be added to `packages/ui/src/tokens.ts` (today it has `target` 48 and `targetCalm` 64). Calm keeps `size.target.calm` = 64; 48 stays the minimum for any tappable item. Added for slice 3 (mobile-designer, 20 Dec 2026), not one of T-4 and T-5 |
| size.target.pointer | 40 (px) | Only for rows inside data tables in Standard mode at 768 px and wider. Never in Calm, never for buttons; 48 stays the default |
| chart.height.sm / md / lg | 280 / 360 / 420 px web; Android 280 dp minimum | Calm 320 / 360 / 360 |
| chart.yearSlot.min | 56 | Width per year on the scrolling time axis (dp or px) |

### 6.2 Print tokens (web proposal T-3, approved; the visit summary uses them on both apps)

| Token | Value |
|---|---|
| print.page | A4 portrait |
| print.margin | 15 mm |
| print.type.name | 18 pt |
| print.type.heading | 14 pt |
| print.type.body | 11 pt (also the disclaimer line) |
| print.type.footer | 9 pt (the "Made on <date>" line only) |
| print.lineHeight | 1.35 |

## 7. Motion

| Token | Duration | Use |
|---|---|---|
| motion.instant | 100 ms | Press feedback, checkbox, toggle |
| motion.standard | 200 ms | Expand/collapse, chip select, fade |
| motion.screen | 300 ms | Screen transitions, bottom sheet |
| motion.easing | cubic-bezier(0.2, 0, 0, 1) | All moves |

These are my starting values. The Material 3 duration/easing page is script-rendered and returned only its
title [S13], so I could not confirm they match Material's tokens. UNVERIFIED; they are valid app tokens either way.

Rules:
- Nothing moves longer than 300 ms; nothing loops or auto-plays; no parallax; no chart draw-in animation.
- Reduced motion: every duration becomes 0 ms (instant cut, or a plain fade of at most 100 ms), and
  progress is shown as static text ("Reading page 2 of 5"). Web: `@media (prefers-reduced-motion: reduce)`.
  Android: honour the system "Remove animations" setting (animator duration scale 0). UNVERIFIED: I did not
  look up the exact Android API; android-developer to confirm. WCAG 2.3.3 (AAA) asks that interaction-triggered
  motion can be disabled [S6]; we meet it voluntarily.
- No motion carries information alone (a progress bar always has a number or a word).

## 8. Layout constants

- Minimum supported width 360 dp / 360 px. Side padding `space.4`.
- Calm Mode: three bottom tabs "Home", "Reports", "Trends", each at least 72 dp tall, icon 32 dp plus a
  20 sp label (`type.calm.label`). Maximum three levels deep.
- Doctor Mode: no navigation chrome except a "Back to my app" button; nothing editable.
- Print (visit summary, REQ-018): A4, black on white regardless of theme, body at least 11 pt, status
  shown with icon and word (not colour), tested in greyscale.

## 9. Date, time and number formats

| Item | Format | Example | Reason |
|---|---|---|---|
| Date | `D MMM YYYY`, day first, month abbreviated in the display language | 19 Dec 2026 | Day-first is the Indian norm; a named month removes the 03/04 day-first vs month-first ambiguity that matters on medical records. Hindi (v1.1) uses the localised month name. |
| Date on chart axis | `D MMM`, year shown once on the axis | 19 Dec | Space |
| Month and year | `MMM YYYY` | Dec 2026 | Some reports give only month |
| Time | 12-hour with am/pm | 2:30 pm | Familiar to the target users; follow the system 24-hour setting if on (Q6) |
| Dates in files and exports | ISO 8601 | 2026-12-19 | Unambiguous in filenames and for machines |
| Lab values | Exactly as printed on the report: same decimals, same unit string; never rounded or converted | 5.8 %, 142 mg/dL | Rounding could change a status or mislead a doctor |
| Digits | Western digits 0 to 9 in every language, including Hindi in v1.1 | 142 | Indian lab reports print Western digits; mixing in Devanagari digits risks misreading (Q2) |
| Large numbers outside lab values (cost, policy sum) | Indian grouping, `en-IN` | 1,00,000 | Matches how users write rupees |
| Decimal separator | `.` | 5.8 | Matches reports |
| Reference range | `low to high unit` in words, not a dash | 150 to 199 mg/dL | Screen readers read a dash badly. Open-ended: "Under 200 mg/dL", "Above 40 mg/dL" |
| Change since last test | Signed, with words and arrow icon | Up 12 since 14 Jun 2026 | Words first |

Implementation: format through the i18n layer (ADR-007), using `Intl.DateTimeFormat('en-IN', ...)` on web
and the equivalent locale formatter on Android, never by string concatenation. Month names then come from
the locale, so Hindi needs no new code. UNVERIFIED: that `en-IN` yields exactly "19 Dec 2026" on every
Android version; android-developer adds a unit test with that literal string.

## 10. Component notes that follow from the tokens

- Buttons: filled (`primary` / `onPrimary`) for the one main action per screen; outlined (`outline` border)
  for secondary; text buttons only for low emphasis ("Cancel"). Minimum height 56 dp (Calm 64).
- Undo instead of "are you sure?": an 8-second snackbar on `surfaceContainerHigh` with `onSurface` text
  (13.75 light, 11.15 dark) and an "Undo" button at least 48 dp tall.
- Inputs: 56 dp tall, 1 dp `outline` border (2 dp `primary` on focus), label always visible above the field, never placeholder-only.
- Errors: `error` text with an error icon and a plain-words message ("Name is needed"), and an
  `errorContainer` banner for form-level errors.

## 11. Not in this file

Screen layouts (`docs/design/mobile/`, `docs/design/web/`), icon artwork, copy per screen, brand and logo.
Hindi strings arrive in v1.1; line heights are generous because Devanagari needs more vertical room than Latin.

## 12. Open questions

- Q1. Dynamic colour: proposed OFF so checked contrast holds. Option: allow for neutral surfaces only. Recommendation: OFF in v1.
- Q2. Hindi digits: Western only. Option: user setting for Devanagari digits in v1.1. Recommendation: Western only, revisit with Hindi-speaking users.
- Q3. Colour-blind review: the simulation used constants typed from memory. Recommendation: two family members with colour-vision deficiency review the status chips and the chart before slice 1.
- Q4. Doctor Mode sizes (28 sp body, 56 sp values) are an estimate. Recommendation: test at arm's length with a doctor on a 360 dp phone.
- Q5. Cap extra system font scaling in Doctor Mode at 1.3x? Recommendation: yes; uncapped 200% leaves one value per screen.
- Q6. 12-hour vs 24-hour time. Recommendation: 12-hour default, follow the system 24-hour setting.
- Q7. Series1 on the light band is 3.92:1 (passes the 3:1 graphics rule). If design-manager wants every graphic at 4.5:1, darken series1 light to about #A94F08 (not yet computed). Recommendation: keep.

## 13. Sources (all accessed 19 Dec 2026)

| ID | Fact used | URL | Result |
|---|---|---|---|
| S1 | WCAG 2.2 SC 1.4.1 Use of Color, Level A: "Color is not used as the only visual means of conveying information" | https://www.w3.org/TR/WCAG22/ ; https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html | Verified |
| S2 | SC 1.4.3 Contrast (Minimum), AA: text at least 4.5:1, large text 3:1; luminance formula | https://www.w3.org/TR/WCAG22/ | Verified (ratios); formula applied from the WCAG definition as I know it |
| S3 | SC 1.4.11 Non-text Contrast, AA: UI components and graphics at least 3:1 against adjacent colours | https://www.w3.org/TR/WCAG22/ | Verified |
| S4 | SC 1.4.4 Resize Text, AA: up to 200% without loss of content or functionality | https://www.w3.org/TR/WCAG22/ | Verified |
| S5 | Android: interactive elements at least 48 dp, at least 8 dp apart, about 9 mm | https://support.google.com/accessibility/android/answer/7101858 | Verified |
| S6 | WCAG 2.2: 2.5.8 Target Size (Minimum) AA, 24 x 24 CSS px; 2.4.11 Focus Not Obscured (Minimum) AA; 2.4.13 Focus Appearance AAA (2 px perimeter, 3:1); 2.3.3 Animation from Interactions AAA | https://www.w3.org/TR/WCAG22/ ; https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | Verified; the exceptions of 2.5.8 were not read |
| S7 | Noto Devanagari repository under SIL OFL 1.1, OFL.txt present | https://github.com/notofonts/devanagari | Verified for the repository; page does not name "Noto Sans Devanagari" |
| S8 | Noto Latin, Greek, Cyrillic repository under SIL OFL 1.1 | https://github.com/notofonts/latin-greek-cyrillic | Verified for the repository; page does not list "Noto Sans" |
| S9 | Android: cues other than colour; M3 colour-role pairing (on-primary on primary); dynamic colour optional, Android 12+ | https://developer.android.com/guide/topics/ui/accessibility/principles ; https://developer.android.com/develop/ui/compose/designsystems/material3 | Verified |
| S10 | OFL 1.1: free use and redistribution, including bundled in commercial software if licence text and copyright notice are kept; not sold alone | https://openfontlicense.org/open-font-license-official-text/ | Verified (summary of the page) |
| S11 | M3 in Compose: default type scale (Roboto; bodyLarge 16/24, titleLarge 22/28 ...), shape scale sample 4/8/12/16/24 dp, tonal elevation | https://developer.android.com/develop/ui/compose/designsystems/material3 | Verified |
| S12 | Google Fonts licence page for Noto Sans Devanagari | https://fonts.google.com/noto/specimen/Noto+Sans+Devanagari/license | NOT verified: returned only a title |
| S13 | M3 easing/duration tokens; M3 accessibility/touch-target page; M3 type-scale tokens | https://m3.material.io/styles/motion/easing-and-duration/tokens-specs ; https://m3.material.io/foundations/designing/structure ; https://m3.material.io/styles/typography/type-scale-tokens | NOT verified: script-rendered, only titles returned; Android developer pages used instead (S5, S9, S11) |

Not looked up at all (marked UNVERIFIED above): Material Symbols icon names, the Machado et al. matrices,
the Okabe-Ito origin, the Android reduce-motion API, exact `en-IN` output.

## Appendix A. Contrast and colour-vision check (full output)

Generated 19 Dec 2026 by a short Node script: WCAG relative luminance
(L = 0.2126 R + 0.7152 G + 0.0722 B on linearised sRGB), ratio = (L1 + 0.05) / (L2 + 0.05);
Machado et al. 2009 simulation matrices (severity 1.0) and CIE76 dE in CIELAB (D65) for colour-blind
pairs. PASS uses 4.5 for text and 3 for non-text. "link" in the output is the same colour as `primary`.
Result: 0 FAIL lines. The script lives only in the author's scratch folder; regenerate it from the formula above if a hex changes.

```
## light roles
text onSurface #1C1B1F on surface #FBFAF7: 16.41 PASS
text onSurfaceVariant #48454E on surface #FBFAF7: 8.99 PASS
text onSurface #1C1B1F on surfaceContainer #F1EFEA: 14.91 PASS
text onSurfaceVariant #48454E on surfaceContainer #F1EFEA: 8.17 PASS
text onSurface #1C1B1F on surfaceContainerHigh #E9E6E0: 13.75 PASS
text onPrimary #FFFFFF on primary #1F5F7A: 7.06 PASS
text onPrimaryContainer #0B3141 on primaryContainer #CFE8F3: 10.78 PASS
text onSecondary #FFFFFF on secondary #47606D: 6.64 PASS
text onSecondaryContainer #0E1F27 on secondaryContainer #D5E4EC: 12.97 PASS
text onError #FFFFFF on error #B3261E: 6.54 PASS
text onErrorContainer #410E0B on errorContainer #F9DEDC: 12.77 PASS
text primary #1F5F7A on surface #FBFAF7: 6.76 PASS
text secondary #47606D on surface #FBFAF7: 6.36 PASS
text error #B3261E on surface #FBFAF7: 6.26 PASS
text link #1F5F7A on surface #FBFAF7: 6.76 PASS
non-text outline #767079 vs surface #FBFAF7: 4.61 PASS
non-text outline #767079 vs surfaceContainer #F1EFEA: 4.19 PASS
non-text primary #1F5F7A vs surface #FBFAF7: 6.76 PASS

## light status
high: fg #A83A00 on surface 6.15; fg on surfaceContainer 5.59; onContainer #4A1A00 on container #FFE3D3 11.94; fg #A83A00 on container 5.25; container vs surface 1.17
low: fg #1D4F9C on surface 7.59; fg on surfaceContainer 6.89; onContainer #0B2347 on container #DCE7FA 12.52; fg #1D4F9C on container 6.36; container vs surface 1.19
inRange: fg #146C43 on surface 6.18; fg on surfaceContainer 5.61; onContainer #06301D on container #D6F0E0 12.01; fg #146C43 on container 5.34; container vs surface 1.16
unverified: fg #5C5C66 on surface 6.33; fg on surfaceContainer 5.75; onContainer #24242B on container #E8E8EE 12.63; fg #5C5C66 on container 5.42; container vs surface 1.17
sourceDeleted: fg #8A2A6A on surface 7.68; fg on surfaceContainer 6.98; onContainer #47102F on container #F8E0EE 12.21; fg #8A2A6A on container 6.45; container vs surface 1.19
-- colour-blind pairwise CIE76 dE of status fg (normal, deuteranopia, protanopia, tritanopia):
high vs low: normal 103 deut 101 prot 87 trit 92
high vs inRange: normal 86 deut 38 prot 23 trit 95
high vs unverified: normal 70 deut 57 prot 48 trit 70
high vs sourceDeleted: normal 67 deut 62 prot 66 trit 27
low vs inRange: normal 79 deut 64 prot 66 trit 15
low vs unverified: normal 43 deut 45 prot 39 trit 22
low vs sourceDeleted: normal 46 deut 39 prot 22 trit 69
inRange vs unverified: normal 43 deut 19 prot 27 trit 28
inRange vs sourceDeleted: normal 89 deut 24 prot 47 trit 75
unverified vs sourceDeleted: normal 46 deut 6 prot 21 trit 48

## light chart series on surface #FBFAF7 and on chart-band reference
series1 #B3590D: vs surface 4.62
series2 #0072B2: vs surface 4.97
series3 #00785A: vs surface 5.25
series4 #B0428A: vs surface 5.04
series5 #6A5A00: vs surface 6.54
series6 #C62828: vs surface 5.39
series7 #5B5FC7: vs surface 5.15
series8 #3E3E3E: vs surface 10.25
band #DDEBE3 vs surface 1.18 (decorative fill; has outline edges)
series1 vs band 3.92
series2 vs band 4.21
series3 vs band 4.45
series4 vs band 4.27
series5 vs band 5.55
series6 vs band 4.57
series7 vs band 4.37
series8 vs band 8.69
-- series pairwise min dE over normal/deut/prot/trit (lowest 6 pairs)
s1-s5 minDE 7
s5-s6 minDE 9
s1-s6 minDE 10
s2-s3 minDE 11
s2-s7 minDE 11
s2-s4 minDE 14

## dark roles
text onSurface #E5E2E6 on surface #121316: 14.47 PASS
text onSurfaceVariant #C9C5CE on surface #121316: 10.93 PASS
text onSurface #E5E2E6 on surfaceContainer #1E1F23: 12.82 PASS
text onSurfaceVariant #C9C5CE on surfaceContainer #1E1F23: 9.69 PASS
text onSurface #E5E2E6 on surfaceContainerHigh #292A2F: 11.15 PASS
text onPrimary #003548 on primary #8CCDE8: 7.49 PASS
text onPrimaryContainer #CFE8F3 on primaryContainer #134B62: 7.46 PASS
text onSecondary #1B333F on secondary #B2CBD8: 7.81 PASS
text onSecondaryContainer #D5E4EC on secondaryContainer #304A56: 7.21 PASS
text onError #690005 on error #FFB4AB: 7.72 PASS
text onErrorContainer #FFDAD6 on errorContainer #93000A: 7.24 PASS
text primary #8CCDE8 on surface #121316: 10.63 PASS
text secondary #B2CBD8 on surface #121316: 10.99 PASS
text error #FFB4AB on surface #121316: 10.94 PASS
text link #8CCDE8 on surface #121316: 10.63 PASS
non-text outline #948F99 vs surface #121316: 5.88 PASS
non-text outline #948F99 vs surfaceContainer #1E1F23: 5.21 PASS
non-text primary #8CCDE8 vs surface #121316: 10.63 PASS

## dark status
high: fg #FFA878 on surface 9.84; fg on surfaceContainer 8.72; onContainer #FFE3D3 on container #5C2200 10.20; fg #FFA878 on container 6.61; container vs surface 1.49
low: fg #9CC3FF on surface 10.32; fg on surfaceContainer 9.14; onContainer #DCE7FA on container #0F3470 9.66; fg #9CC3FF on container 6.68; container vs surface 1.54
inRange: fg #7FD8A5 on surface 10.85; fg on surfaceContainer 9.62; onContainer #D6F0E0 on container #0B4A2B 8.58; fg #7FD8A5 on container 6.05; container vs surface 1.79
unverified: fg #BFBFCC on surface 10.21; fg on surfaceContainer 9.05; onContainer #E8E8EE on container #3A3A44 9.21; fg #BFBFCC on container 6.18; container vs surface 1.65
sourceDeleted: fg #F2A6D4 on surface 9.89; fg on surfaceContainer 8.77; onContainer #F8E0EE on container #5E1C45 9.77; fg #F2A6D4 on container 6.47; container vs surface 1.53
-- colour-blind pairwise CIE76 dE of status fg (normal, deuteranopia, protanopia, tritanopia):
high vs low: normal 76 deut 76 prot 65 trit 68
high vs inRange: normal 68 deut 27 prot 15 trit 76
high vs unverified: normal 51 deut 47 prot 40 trit 43
high vs sourceDeleted: normal 50 deut 50 prot 51 trit 12
low vs inRange: normal 64 deut 50 prot 53 trit 14
low vs unverified: normal 27 deut 29 prot 24 trit 25
low vs sourceDeleted: normal 40 deut 27 prot 15 trit 60
inRange vs unverified: normal 47 deut 21 prot 29 trit 33
inRange vs sourceDeleted: normal 78 deut 23 prot 41 trit 68
unverified vs sourceDeleted: normal 33 deut 2 prot 12 trit 35

## dark chart series on surface #121316 and on chart-band reference
series1 #F5A33B: vs surface 9.01
series2 #56B4E9: vs surface 8.05
series3 #4DD0A8: vs surface 9.65
series4 #F29AD0: vs surface 9.12
series5 #E6D84A: vs surface 12.64
series6 #FF8A80: vs surface 8.14
series7 #A9ADFF: vs surface 8.94
series8 #D0D0D0: vs surface 12.04
band #1F3A2E vs surface 1.51 (decorative fill; has outline edges)
series1 vs band 5.98
series2 vs band 5.34
series3 vs band 6.40
series4 vs band 6.05
series5 vs band 8.39
series6 vs band 5.40
series7 vs band 5.94
series8 vs band 8.00
-- series pairwise min dE over normal/deut/prot/trit (lowest 6 pairs)
s2-s7 minDE 6
s1-s5 minDE 10
s2-s4 minDE 11
s3-s8 minDE 11
s2-s3 minDE 12
s1-s6 minDE 12
```
