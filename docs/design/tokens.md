# Design tokens (shared by Android and web)

Owner: mobile-designer. Status: DRAFT for design-manager review. Date: 19 Dec 2026; redesigned 22 Dec 2026 for layout "C" (OD-034, OD-035).
Consumers: `packages/ui` (react-developer), the Android theme (android-developer), and the web
specs in `docs/design/web/` (web-designer). Propose changes to the mobile-designer; do not fork.

Scope: PRD REQ-015 to REQ-019, REQ-027, REQ-028 and REQ-032. Rules come from the repo's UI rules
(70-year-old first-time user, doctor with 30 seconds, status = icon + colour + word, WCAG 2.2 AA,
Material 3 with Apple-style restraint, every string through i18n).

**Since 1 January 2027 (STORY-132) the Standard look is written in `docs/design/look/components.md`.** Where that file and this one differ (sections 2 to 6: colours, type, space, corners, sizes), that file wins for Standard. This file stays the
source for Calm's sizes and Doctor Mode, and for the rules the look does not touch.

Related: the colour and mode setting, inside "How the app looks", is `docs/design/appearance.md`; the components to change are
`docs/design/c-layout-components.md`. The code still holds the previous values until those PRs land.

## 0. How to read this file

- Names are written once, in dot form, and both apps use them verbatim:
  - Android: dot becomes camelCase on an `AppTokens` object (`color.onSurface` becomes `AppTokens.color.onSurface`). Roles that exist in Material 3's `ColorScheme` (surface, onSurface, primary, error, ...) map straight onto the field of the same name.
  - Web: dot becomes a CSS custom property in kebab-case (`color.onSurface` becomes `--color-on-surface`).
- Every hex value was run through the WCAG formula (Appendix A). Each ratio stated here is copied from
  that output. Re-run the script if any hex changes.
- "Decided" here means the mobile-designer's proposal, pending design-manager approval. Items that
  need a decision are in section 12.
- Older design documents and stories give Standard sizes as numbers (body 18, main buttons 56, rows 56 and 72). Since STORY-129 they mean `type.body`, `size.targetMain` and `size.row`, with the values of this file. Calm numbers there still hold.
- External facts carry a source number [S1] to [S15], listed in section 13 with URL and access date.
  Anything I could not verify is marked UNVERIFIED.

## 1. Principles that drive the tokens

1. Information is never carried by colour alone [S1]. Status = icon + colour + word. Chart series = colour + direct label + line pattern. Android's own guidance says the same [S9].
2. Text is at least 4.5:1 against its background; UI boundaries, icons and chart marks at least 3:1 [S2, S3]. Primary text is far above that in all four sets, because the main user is old and reads in sunlight.
3. Standard has the sizes of a regular app: body 15 sp, nothing under 12 sp. Large text is what Calm is for (owner, 1 Jan 2027, STORY-129): body 22 sp, nothing of its own under 20. In both, text follows the system font scale up to 200% without loss of content [S4].
4. Restraint: calm neutral surfaces, one accent, grouped lists, large titles, no gradients, no shadows on content, no decorative colour. Colour is kept for meaning (status, chart series).
5. The person picks a palette (Cool or Warm) and a mode. Status colours and chart series 2 to 8 are the same in both palettes, so a colour never changes its meaning between two family members' phones.

## 2. Colour roles

Names follow Material 3 role names [S9]. Two **palettes**, `cool` (default) and `warm`, each in `light` and
`dark`: four sets with the same role names. The **mode** (light or dark) follows the phone unless the person
chooses one; the palette is a separate choice (`docs/design/appearance.md`). Dynamic colour (Android 12+
wallpaper colours) is OFF: status and chart colours were checked against these exact surfaces.

Code (`packages/ui`): `palettes.cool.light`, `palettes.cool.dark`, `palettes.warm.light`,
`palettes.warm.dark`. The existing export `color` stays and equals `palettes.cool`, so code and tests that
read `color.light` keep working. Web custom properties keep their names (`--color-on-surface`); only the
values change with the palette and mode.

### 2.1 Core roles

| Token | Cool light | Cool dark | Warm light | Warm dark |
|---|---|---|---|---|
| color.surface | #F3F4F6 | #000000 | #F4EFE9 | #161210 |
| color.surfaceContainer | #FFFFFF | #17191C | #FFFCF8 | #211C19 |
| color.surfaceContainerHigh | #E9EBEE | #24272B | #EAE3DA | #2E2823 |
| color.onSurface | #101418 | #F2F4F6 | #241E1A | #F1EAE3 |
| color.onSurfaceVariant | #4B535C | #B7BEC6 | #564C44 | #C9BDB2 |
| color.primary | #005E66 | #6FD3DA | #55306B | #D9B6EE |
| color.onPrimary | #FFFFFF | #00363B | #FFFFFF | #35124A |
| color.primaryContainer | #DCEFF0 | #0B454B | #EEE3F4 | #48285C |
| color.onPrimaryContainer | #002F33 | #CDF3F5 | #2D1140 | #F2E0FB |
| color.secondary | #44606A | #AFC8D0 | #6B5566 | #D3BFCB |
| color.onSecondary | #FFFFFF | #17323A | #FFFFFF | #382C33 |
| color.secondaryContainer | #DAE6EA | #2E474F | #EFE0E9 | #50424A |
| color.onSecondaryContainer | #0D2026 | #D6E8EE | #27151F | #F2DDE7 |
| color.error | #B3261E | #FFB4AB | #B3261E | #FFB4AB |
| color.onError | #FFFFFF | #690005 | #FFFFFF | #690005 |
| color.errorContainer | #F9DEDC | #93000A | #F9DEDC | #93000A |
| color.onErrorContainer | #410E0B | #FFDAD6 | #410E0B | #FFDAD6 |
| color.outline | #737B84 | #7F8790 | #83776C | #948779 |
| color.outlineVariant | #DEE1E5 | #2E3237 | #DDD4C9 | #3A332D |
| color.scrim | #000000 at 40% | #000000 at 60% | #000000 at 40% | #000000 at 60% |

| Token | Use |
|---|---|
| surface | Screen background |
| surfaceContainer | Groups, cards, list rows, chart panel, tab bar |
| surfaceContainerHigh | Sheets, selected rows, dialogs, snackbar |
| primary | Main action, links, focus ring, selected tab |
| primaryContainer | Selected tab pill, info banners |
| error | System errors only (upload failed). NOT the colour of a high value |
| outline | Borders of inputs and buttons; range-line track (3:1) |
| outlineVariant | Separators inside a group only. Never a boundary a person needs to find |

`tertiary` is not used; do not add one.

### 2.2 Contrast

Every text and boundary pair in all four sets is in Appendix A: 89 pairs x 4 sets = 356 contrast checks and 16 same-pattern series checks, 0 fail.
Re-run `node docs/design/tools/check-palettes.mjs` after any change. Disabled controls are exempt from WCAG
contrast. A disabled control, **offline ones included, on every screen and row**, keeps opacity 1 (never 0.7 or any other fade) and uses the disabled
colours (label onSurfaceVariant, fill surfaceContainerHigh, border outlineVariant). It ALWAYS has a visible reason line beneath it.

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
| status.unclear | Can't tell if High or Low | help_outline | A question mark in a ring: the printed range can't decide (only a result printed with "<" or ">", `contracts/SIGNED-VALUES.md`) |

I did not fetch the icon catalogue; the names are from my knowledge of Material Symbols. UNVERIFIED:
react-developer confirms each name exists at build time (https://fonts.google.com/icons). Icons in a status pill are
the sizes of the pill table below, drawn in the status foreground colour, always next to the word, never alone.
**The two question marks must look different on both apps:** Unverified (`help`) is a filled disc with the mark cut out;
Can't tell (`help_outline`) is a ring with the mark inside. (Android draws both as a ring today.)

Status colours are the same in Cool and Warm; they differ only by mode. fg = icon and word colour on a page
surface; container = pill background; onContainer = text on a pill. In code: `statusHigh`,
`statusHighContainer`, `statusHighOnContainer`, and so on.

| Token | Light | Dark |
|---|---|---|
| status.high fg | #A04A00 | #F37F2A |
| status.high container | #FCEAD6 | #4F2A06 |
| status.high onContainer | #3F1E00 | #FFE5CC |
| status.low fg | #383DA5 | #6AA0FD |
| status.low container | #E5E8FA | #262F6B |
| status.low onContainer | #121B52 | #E2E6FF |
| status.inRange fg | #1B7340 | #69C585 |
| status.inRange container | #E0F1E8 | #11452C |
| status.inRange onContainer | #082A18 | #D6F5E3 |
| status.unverified fg | #50535A | #BCC5D2 |
| status.unverified container | #EBEDF0 | #363B41 |
| status.unverified onContainer | #20252B | #F2F4F6 |
| status.sourceDeleted fg | #611542 | #D284C1 |
| status.sourceDeleted container | #F8E3EF | #57203F |
| status.sourceDeleted onContainer | #41102B | #FBE0EE |
| status.noRange fg | #433700 | #F2DF87 |
| status.noRange container | #F1EACB | #463B0C |
| status.noRange onContainer | #2C2300 | #F5ECC4 |

**Can't tell if High or Low** has no colours of its own: it uses `status.noRange` fg, container and onContainer, the
same pill sizes, and **no range line** (the range text still shows).

**Status pill** (layout C): `radius.full`, container fill, icon 18 dp (Calm 24) in fg, word in
onContainer, `type.bodySmall` weight 700, padding 4 x 12. It wraps; it is never truncated. It sits at the
end of the value row, or on its own line when it does not fit.

| Pill size | Icon | Word (weight 700) | Padding (top/bottom x sides) |
|---|---|---|---|
| Standard | 18 | type.bodySmall, 16 | 4 x 12 |
| Calm | 24 | type.calm.bodySmall, 20 | 6 x 14 |
| Doctor | 40 | type.doctor.label, 24 | 8 x 16 |

**Source deleted.** Where a value shows a range state (High, Low, In range, No range on report, Can't tell), there is
**one pill with both words**, in that state's colours: the state's icon and word, then `link_off` and "Source deleted"
("High, Source deleted"; "No range on report, Source deleted"). It wraps inside the pill; no second Source deleted
pill is drawn, and a test id for "Source deleted" sits on those words inside the pill. A separate pill in the
`status.sourceDeleted` colours is used **only where no range state is shown** (for example a report's own row).
Unverified stays its own pill. In v1 "Source deleted" comes about only when the operator removes a report on request
(no one can delete a report in the app), so tests make it with seeded data or that route.

Contrast: fg at least 4.5:1 on all three page surfaces and on its own pill; onContainer at least 8.5:1 on
the pill (Appendix A).

### Colour-blind check: method and result

Method: Machado, Oliveira and Fernandes (2009) simulation at severity 1.0 in linear RGB for protanopia,
deuteranopia and tritanopia; distance between two colours = Euclidean distance in OKLab x 100. The matrices
are the ones in the palette validator of the `dataviz` tool used to write this file; I did not fetch the paper.
Working rule from that validator: under 6 the pair cannot rely on colour, 6 to 8 is acceptable only with a
second cue, 8 or more is the target.

- High versus Low, the pair that matters most: 24.8 or more in every simulation, both modes.
- Lowest of all 15 status pairs: light 7.0 (High / In range, deuteranopia), dark 6.2 (Low / In range,
  tritanopia). Both are in the 6 to 8 band. Every status also has its own icon shape and word.
- Lowest without simulation: 13.0 (In range / Unverified, light), for the same reason acceptable: tick in a
  filled circle versus a question mark, and two different words.

**High against `error`** is not separable by colour: 1.1 under deuteranopia in light (Appendix A.4), and no amber
tried did much better. This is accepted on one rule: **`error` never appears inside a value row, pill, range line
or chart**, and always comes with the error icon and words.

Two more consequences: pill container fills are not a cue at all, and the Unverified foreground is close to
`primary` for some colour-blind readers, so a status word in fg colour always has its icon and never looks like a
link on its own.

The icon and word are never dropped wherever a status appears (pill, list, tooltip, accessibility label, Doctor
Mode, print), and the seven icon shapes stay distinct.

Full table in Appendix A. A review by a family member with colour-vision deficiency is still open (Q3).

## 3.1 Changes from the approved mock-ups

The owner approved direction C's layout and saw its colours and direction B's. These differ in the spec:

| What | Mock-up | Now | Why |
|---|---|---|---|
| Low (both palettes, light) | Cool #3D4DA8 (indigo); Warm #1E5585 (blue) | #383DA5 | One Low colour in both palettes, so it means the same on two family phones. With the mock-up values, Low and In range were only 4.0 apart under tritanopia, below the floor of 6; now 8.8 |
| In range (light) | Cool #256444; Warm #2F6238 | #1B7340 | Same reason |
| High (light) | Cool #8C4600; Warm #8A4300 | #A04A00 | Tuned with the other five so every status pair clears 6 (High / In range 7.0, High / Unverified 10.6 at the lowest) |
| Warm status colours | B's own | the shared set, as above | Status never changes with the palette |
| Warm chart series 1 | #6A3D85 | #55306B | Series 1 is the palette's accent, so a one-test chart matches the buttons; #55306B is Warm's accent |
| Unverified, Source deleted, No range | not shown, or draft | tuned as a set | Same check |

Pills look slightly different for these reasons; layout, neutrals and accents are as approved.

## 4. Chart tokens (REQ-015, REQ-032)

Chart background is `color.surface` (the same colour all series ratios were measured against). Text on
charts (axis labels, direct labels) is `color.onSurface`, 12 sp (Calm 20 sp, Doctor 24 sp).

### 4.1 Series colours

One colour per marker series (marker = lab test). Series 1 is the palette's accent, so a single-test chart
matches the app. Series 2 to 8 are the same in both palettes. The default chart shows at most four series.

| Token | Cool light | Cool dark | Warm light | Warm dark |
|---|---|---|---|---|
| color.chartSeries1 | #005E66 | #6FD3DA | #55306B | #D9B6EE |
| color.chartSeries2 | #963A00 | #FEA902 | #963A00 | #FEA902 |
| color.chartSeries3 | #C15B97 | #E04D74 | #C15B97 | #E04D74 |
| color.chartSeries4 | #476BE3 | #4A80F4 | #476BE3 | #4A80F4 |
| color.chartSeries5 | #7E7527 | #AD7D1A | #7E7527 | #AD7D1A |
| color.chartSeries6 | #8C3EB7 | #4CBA89 | #8C3EB7 | #4CBA89 |
| color.chartSeries7 | #542507 | #D26BCA | #542507 | #D26BCA |
| color.chartSeries8 | #1B294D | #B1E871 | #1B294D | #B1E871 |

Each is at least 3:1 on every page surface and on the range band (Appendix A). Text is never set in a series
colour; direct labels use `onSurface` with a small swatch. A series line or point is not a control colour: the
chart carries no other accent-coloured text, so series 1 is not read as a link.

Colour-blind rule: series n and series n + 4 are drawn with the same line pattern, so those four pairs must be at
least 8 apart in every simulation; the script fails otherwise. Result: 10.1 or more in all four sets. Series 1
to 4: lowest 10.1. Across all eight, some pairs with DIFFERENT patterns are closer (lowest 7.0 in light, 6.9 in
dark); the pattern separates those. So colour never identifies a series alone:
1. A direct label at the end of each line (series name in `onSurface`, with a swatch). No legend-only identification.
2. A line pattern per series: series1 solid, series2 dashed (8 dp dash, 4 dp gap), series3 dotted
   (2 dp dash, 4 dp gap), series4 dash-dot; series 5 to 8 repeat solid, dashed, dotted, dash-dot.
3. Line width 3 dp (web 3 px).

### 4.2 Reference band, point shapes and states

| Token | Value | Rule |
|---|---|---|
| chart.band.fill (`chartBandFill`) | #E3E9EC / #262B30 / #ECE7DC / #2D2925 (Cool light, Cool dark, Warm light, Warm dark) | The report's own reference range, shaded. Neutral, not green. Decorative fill, so always paired with the edge and the label |
| chart.band.edge | = color.outline | 1 dp dashed lines at the low and high limits |
| chart.band.label | = color.onSurfaceVariant | Text on the chart, e.g. "Reference range 150 to 199 mg/dL" |
| chart.grid | = color.outlineVariant | Decorative gridlines, 1 dp |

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

### 4.3 Range bar

Second version, 1 Jan 2027 (STORY-130, owner decision OD-059). It replaces rule C1 ("one fixed place outside the range").

A small picture of one value against **that report's own range**. It says where in the range the value is, and how far
outside it, up to one range width. It adds no advice, and it never says how serious a result is: that differs from test
to test and no source gives it. Clinical conditions: `docs/clinical/range-bar.md` (1 Jan 2027). C2, C3 and C4 below stay
from the sign-off of 22 Dec 2026.

Where the bar is: Home value rows and the values of a report (DF-3). Not in the Trends list or the TR-2 chart (the chart
shows the range), on any check screen (VR-2, the upload review: the person must compare the number with the paper), in
Doctor Mode, in print or on the emergency card. No bar for a value that waits for a person.

**What a value row holds** (a bar never shows without the range text):

| Row | Status pill | Range bar | Range text | Change since last time |
|---|---|---|---|---|
| Home | yes | yes | yes | yes |
| DF-3 report values | yes | yes | yes | no |
| TR-1 test row | yes | no | yes | no |
| VR-2 "Read as" | yes | no | yes | no |

**Sizes** in px or dp. One table in code: `RANGE_LINE_SIZES` in `packages/core/src/insights/range-line.ts`.

| Part | Table row (28 high) | Card (phone website, Android) | Calm | Colour |
|---|---|---|---|---|
| Height | 18 | 24 | 28 | |
| Band (the range) | 10 high | 14 | 18 | chartBandFill, edge outline, always (C4) |
| Track and band edge | 1.5 | 2 | 3 | outline, always (C4) |
| Mark in range, upright (`mi`) | 4 x 16 | 6 x 24 | 8 x 28 | status fg |
| Mark outside, triangle up High, triangle down Low (`mo`) | 10 | 16 | 20 | status fg |
| Gap between band and triangle (`g`) | 2 | 3 | 4 | |
| Room for the double arrow (`e`) | 11 | 18 | 22 | the mark's colour |
| Track beside the band: value in range (`side`) / on the side not in use (`rest`) | - | 40 / 16 | 40 / 16 | |

- **(C4)** Track and band are neutral. Status colour is on the mark and its double arrow only. No coloured zones.
- The mark has a 1 dp surfaceContainer ring, so it stands out on the band's edge.
- **No middle line:** it reads as a target, and the middle of a range is not the best value.
- Accepted by the app and not by a person ("Unverified"): the same shape and place, drawn hollow.
- Source deleted: drawn as its range state, with no badge; the row's pill carries the words.
- **Limits:** on cards and in Calm the two limits stand under the band's ends (`type.bodySmall`, Calm
  `type.calm.bodySmall`, onSurfaceVariant). If they would come within 8 of each other, neither shows. In a table the
  range text stands beside the bar.
- **Said once per page** that has a bar (`status.barNote`): "The shaded part is the range on that report. A double arrow
  means further out than the bar can show. The bar does not show how serious a result is, and bars of different tests or
  reports cannot be compared."

**Places** (one pure function in `packages/core`, used by both apps). `W` is the bar's width. `unit` is the range width
`high - low`, or the limit itself when there is only one. `go` stands for one unit and is the same inside and outside.
- **Tables:** the band is always in the same place, so rows compare down the page.
  `go = (W - 2e - 2g - mi - 2mo) / 3`, `bandStart = e + mo + go + g`, `bandEnd = bandStart + go + mi`; lower limit only:
  `bandEnd = W - e`.
- **Cards and Calm:** each stands alone, so the room goes to the side in use.
  - In range: `bandStart = side`, `bandEnd = W - side`, `go = band - mi`. Upper limit only: `bandStart = 0`. Lower limit
    only: `bandEnd = W`, `go = (band - mi) / 2`.
  - High: `go = (W - rest - mi - g - mo - e) / 2`, `bandStart = rest`, `bandEnd = rest + go + mi`; no lower limit:
    `rest = 0`. Low: the same, mirrored.
- **In range:** `x = bandStart + mi/2 + (value - low) / unit x go`, never past `bandEnd - mi/2`. Upper limit only: 0 takes
  the place of `low`, and the mark never goes left of `bandStart + mi/2`. The mark is always whole inside the band.
- **Outside:** `t` is the distance from the limit divided by `unit`; the mark's centre is `g + mo/2 + min(t, 1) x go`
  beyond the band.
- **`t > 1`:** the mark stays at the end and a double arrow stands beyond it. This is a drawing limit, the same for every
  test. It never changes colour, size or words with distance.
- A side without a limit has no track and no band edge.

Draw **no bar** (the range text still shows) when any of these holds:
- **(C2)** the report row does not have exactly one printed range: none, or several (tiers such as Desirable,
  Borderline, High; ranges by sex or age), or a range with words round it ("70 - 100 (Fasting)");
- the value or a limit is not a plain number ("<0.5", "Positive"). Thousands commas are fine ("6,800", "2,45,000");
- two limits with `low >= high`, or a single limit that is 0 or negative;
- **(C3)** value and range are not in the same unit. Both as printed, or both converted by the same rule; never
  one of each, and a bound is never rounded. A range that may be in another scale is stored without limits, so it has none;
- the value waits for a person, or the status is No range or Can't tell;
- the printed H or L, or the status, disagrees with the printed numbers. A strict "< 200" with 200 is High: the mark
  stands right at the limit, outside the band;
- `go` would be under 30: there is no room to tell places apart (a table bar narrower than 140).

The picture must never contradict the word.

Tests in `packages/core/test/STORY-130.range-bar.test.ts`: 15 number examples, and 30,000 generated rows for which the
mark keeps its side, stays in the bar, and a higher value never stands further left.

Accessibility: hidden from screen readers, the limits too (the row label already reads value, status and range). Not
touchable: the row is the target. The bar's height does not follow the text size; the limits do.

## 5. Typography

### 5.1 Font family

The **system font**, on both apps. No font is bundled or fetched.

- Web: `font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`.
- Android: leave `fontFamily` unset (the device's default face).
- This replaces the earlier choice of Noto Sans, which was never bundled. Consequences: no font files, licence
  text or download; text shape differs a little between devices. Hindi (v1.1) uses the device's Devanagari
  fallback; test mixed English and Hindi lines on the family's phones before v1.1.
- Weights 400, 500, 700 only.
- Numerals: always Western digits 0 to 9 (section 9). Tabular figures for lab values
  (`font-variant-numeric: tabular-nums`; Android `fontVariant: ['tabular-nums']`).

### 5.2 Scale

Android uses sp. On web 1 sp = 1 CSS px at the browser's default size; rem = px / 16. The web root
font size stays at the browser default (never set `px` on `html`) so the user's browser text-size
setting scales everything. Android follows the system font scale; layouts must not clip at 200% [S4].

Standard scale (STORY-129, 1 Jan 2027: "the regular mode should be like a regular app in its font sizing"):

| Token | sp = px | rem | Line height sp | Weight | Was | Apple's text style of that size [S14] | Use |
|---|---|---|---|---|---|---|---|
| type.body | 15 | 0.9375 | 22 | 400 | 18/28 | Subhead 15/20 | Body text, list rows |
| type.bodySmall | 13 | 0.8125 | 18 | 400 | 16/24 | Footnote 13/18 | A whole sentence in small text: a note, the disclaimer, a group heading |
| type.caption | 12 | 0.7500 | 16 | 400 | 16/24 | Caption 1 12/16 | Smallest allowed: a word, a date, a status pill, a chip, a tab |
| type.label | 13 | 0.8125 | 18 | 500 | 17/24 | Footnote 13/18 | Buttons |
| type.title | 16 | 1.0000 | 22 | 700 | 20/28 | Callout 16/21 | Row and group titles (test names) |
| type.titleLarge | 18 | 1.1250 | 24 | 500 | 26/34 | none | Dialog and sheet titles |
| type.headline | 22 | 1.3750 | 28 | 700 | 32/40 | Title 2 22/28 | Large screen title (layout C), big status words |
| type.value | 22 | 1.3750 | 28 | 700 | 36/44 | Title 2 22/28 | A lab value in a list or check screen |
| type.hero | 34 | 2.1250 | 40 | 700 | 56/60 | Large Title 34/41 | The latest value at the top of TR-2 only (Calm `type.calm.hero`). "Values to check" keeps `type.value` |

The sizes are the team lead's for the owner's wish; the Apple column only shows that they are ordinary ones (Apple's own body is 17/22, and Android's Material 3 body is 16/24 and 14/20 [S15]). `titleLarge`
was set between title and headline. A new visual design is being drawn: the next scale replaces this table and `packages/ui/src/tokens.ts`, and nothing else. No size is written in a component.

Which scale applies: every screen shown before a person has chosen a look (sign-in, invite, first-join consent, lock screen today) uses the Standard scale. The Calm scale applies only once Calm is chosen at setup (owner decision, 20 Dec 2026, option B). On the page where the look is chosen, each card is a sample of its look: Calm's name and sentence are drawn in `type.calm.title` and `type.calm.body`, and Calm stands first.

Web form fields are never under 16 px, whatever the scale says, because an iPhone zooms the page in when a smaller field is touched (known behaviour of Safari; no official page found, UNVERIFIED).

**Calm where it has no size of its own.** Some screens and messages have no Calm design and drew the Standard scale. For a person in Calm they keep the numbers in the "Was" column, and 56 and 72 high controls and rows: `typeInCalm`,
`sizeInCalm`, `gapInCalm` in `packages/ui`. Android: `useRegular()` in `apps/mobile/src/regular-sizes.tsx`. Web: the block `html[data-ui-mode='calm']` at the top of `styles.css` puts them in place of the Standard custom properties. A layer
of other Standard sizes for wide windows starts its rules with `html:not([data-ui-mode='calm'])`. Do not use these for anything new.

Calm Mode scale (REQ-027; chosen at setup; one step larger throughout):

| Token | sp = px | rem | Line height sp | Weight |
|---|---|---|---|---|
| type.calm.body | 22 | 1.375 | 32 | 400 |
| type.calm.bodySmall | 20 | 1.250 | 28 | 400 |
| type.calm.caption | 20 | 1.250 | 28 | 400 |
| type.calm.label | 20 | 1.250 | 28 | 500 |
| type.calm.title | 26 | 1.625 | 34 | 700 |
| type.calm.titleLarge | 30 | 1.875 | 38 | 500 |
| type.calm.headline | 36 | 2.250 | 44 | 700 |
| type.calm.value | 44 | 2.750 | 52 | 700 |
| type.calm.hero | 64 | 4.000 | 68 | 700 |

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
far. To keep the same visual angle, text must be about 1.8 times as big: 18 sp (the body size when this was written) x 1.8 is about 32 sp. I chose
28 sp for body and 56 sp for the key values as a compromise, because a 360 dp wide screen fits only about
16 to 18 characters of 28 sp text per line and one patient's summary (five to eight key values) should fit
with little scrolling. To be tested at arm's length with a real doctor (Q4).

Rules:
- This table wins over STORY-103 AC11 where they differ.
- A large page title is never more than 16% of the window width, so a word is not split (STORY-104 AC1).
- Android sizes are `sp`, so system font scaling applies. Doctor Mode caps the extra system scale at 1.3x
  so content still fits (Q5). Standard and Calm Mode are not capped.
- Web body max line length about 60 characters (`max-width: 38rem`).
- Letter-spacing 0 for body. No all-caps text (harder to read and to translate). No italics for values.
- Body line height is at least 1.4 times the size, in Calm and Doctor 1.4 to 1.5 (our readability rule, not a WCAG pass criterion).

### 5.3 Laptop sizes

Replaced on 1 Jan 2027 by the sizes of the look (`look/components.md` sections 2, 3 and 9). The Standard look keeps the full width from 768 px (STORY-128).

## 6. Spacing, shape, elevation, touch targets, focus

Spacing (dp on Android = CSS px on web; base unit 4):

| Token | Value | Typical use |
|---|---|---|
| space.1 | 4 | Icon-to-text gap in a chip |
| space.2 | 8 | Minimum gap between two touch targets |
| space.3 | 12 | Inside small cards |
| space.4 | 16 | Screen side padding, card padding |
| space.5 | 24 | Large gap inside a dialog or a card |
| space.6 | 32 | Around the one main action |
| space.7 | 48 | Large separations, bottom bar padding |
| space.8 | 64 | Very large separations. Not the web page's side padding, which is `space.4` at every width |

Above a screen's first line and between its sections (they go with the text size): `gap.top` 20, `gap.section` 20 (32 and 24 before STORY-129, which Calm keeps).

Radius: radius.xs 4, radius.sm 8 (document crops), radius.md **16** (groups and cards; was 12), radius.lg 16
(buttons, inputs), radius.xl 24 (sheet top corners), radius.full 999 (pills, tab indicator).

Elevation: none on content. Groups are separated from the page by tone (`surfaceContainer` on `surface`);
sheets and dialogs use `surfaceContainerHigh`. One shadow only, `elevation.dialog` = 6 dp equivalent, for modals.

Touch targets: at least 48 x 48 dp for anything tappable, at least 8 dp between targets; this is Android's
own guidance (about 9 mm physical size) [S5]. On web the same minimum applies to touch layouts (below
768 px). The WCAG 2.2 AA floor is 24 x 24 CSS px [S6]. Smaller text never makes a target smaller. Calm Mode
primary buttons are 64 dp high (`size.target.calm` = 64); "Show Doctor" is 72 dp high and full width.

Icons: 24 dp standard, 32 dp Calm, 40 dp Doctor. Every icon has a visible text label next to it, including
app bar icons; icon-only buttons are not allowed.

Focus ring (web, and Android with hardware keyboard or switch access):

| Token | Value |
|---|---|
| focus.color | `color.primary` (at least 4.5:1 on every page surface in all four sets; 3:1 needed) |
| focus.width | 3 px |
| focus.offset | 2 px, with a 1 px `color.surface` gap between element and ring so it shows on any fill |
| focus.style | solid, follows the element's radius; use `:focus-visible`, never remove the outline |

This also satisfies the stricter AAA criterion 2.4.13 Focus Appearance (ring at least 2 px thick, 3:1
between focused and unfocused states) [S6]. A focused element must not be entirely hidden by a sticky
header or bottom bar (2.4.11, AA, new in 2.2 [S6]): use `scroll-padding-top` equal to the header height
on web, and keep the bottom action bar out of scrolling content on Android.

### 6.0 Grouped lists, large title, tab indicator (layout C)

- **Grouped list**: rows that belong together share one `surfaceContainer` block, `radius.md`, inset
  `space.4` from the screen edges, horizontal padding `space.4`. Rows are separated by 1 dp `outlineVariant`
  (not after the last row). Row vertical padding `space.3`, minimum height `size.row` 56 (Calm 72 on the web, 80 on Android). `gap.section` between
  groups, with an optional group heading above in `type.bodySmall`, `onSurfaceVariant`, sentence case. A whole
  row is one target; a row that opens something ends in a chevron. Cards are groups with one row.
- **Large title**: `type.headline` (Calm `type.calm.headline`), left aligned, first thing in the scrolling
  content under the back row or person button. It wraps, never truncates, scrolls with the content (no
  collapsing bar in v1), and is the screen's heading for focus and screen readers.
- **Tab indicator**: the selected tab has a `primaryContainer` pill (`radius.full`) behind its icon, or behind
  the whole item in the Calm side rail, `onPrimaryContainer` icon, and a weight 700 label in `primary`.
  Unselected: `onSurfaceVariant`, weight 400. Shape and weight both show the selection, not colour alone.
- **Control colours**: radio mark 24 (Calm 28): unselected a 2 dp `outline` ring; selected a 2 dp `primary`
  ring with a 12 (Calm 14) `primary` dot. Chevron: `onSurfaceVariant`. The FAB "Add a report" is an extended
  button, `primary` / `onPrimary`, `radius.lg`, 48 high (Calm 64), icon plus words, no shadow.
- **Focus in a group**: rows are clipped by the rounded corners, so their focus ring is **inset** (3 px inside the
  row edge).
- **Back above a title** (web): an outlined "Back" keeps `space.3` below it, so its border never touches the title. Android's "Back" has no border and needs none.
- **Buttons**: `radius.lg`. Filled, outlined (1.5 dp `outline`; VR-2 "No, change it" keeps its 2 dp `primary`
  border) and text, as in section 10.

### 6.0b "Values to check": VR-2 layout

- "Read as" is one card: test name, value (`type.value`, Calm `type.calm.value`, never `type.hero`) and unit, the status
  pill, the range line, the range text. No change line.
- "Yes, it matches" is filled. "No, change it" is outlined with a **2 dp `primary`** border, the same width and height.
- **One column up to 1279 px, two columns from 1280 (web, Standard).** Below 1280: the row strip at the full content
  width (from 768 at least 220 px high), then the card, the question and the buttons. From 1280: the
  whole page left (about 58%), card, question and buttons right (about 42%). Reading and focus order are picture first in
  both layouts.
- **Answer buttons, web and Android:** in Standard, from 768 up at normal text size, "Yes, it matches" and "No, change it"
  stand in one row; below 768 or at larger text sizes they may stack. In Calm, "No, change it" always stands under "Yes,
  it matches", both the full width of the column, at every width and text size.
- **Android: one page column at every width in v1 (the answer buttons follow the rule above). Calm: one column everywhere,
  the answer buttons included.** 200% zoom gives the narrower layout.

### 6.1 Additional size tokens (web proposals T-4 and T-5, approved by design-manager)

| Token | Value | Rule |
|---|---|---|
| size.target.main | 48 (dp, px); 56 before STORY-129 | Main button and input height in Standard mode, which includes every screen shown before a look is chosen (OD-023). Code token `size.targetMain`. The team lead allows a button that looks 44 high inside a 48 target; not built, it waits for the new design. Calm keeps `size.target.calm` = 64; 48 stays the minimum for any tappable item. Added for slice 3 (mobile-designer, 20 Dec 2026), not one of T-4 and T-5 |
| size.row | 56 (dp, px); 72 before STORY-129 | The least height of a list row, in Standard |
| size.tab | 56 (dp, px) | The least height of a tab of the Standard bottom bar |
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

- Buttons (`radius.lg`): filled (`primary` / `onPrimary`) for the one main action per screen; outlined (`outline` border)
  for secondary; text buttons only for low emphasis ("Cancel"). Minimum height 48 dp (Calm 64).
- Undo instead of "are you sure?": an 8-second snackbar on `surfaceContainerHigh` with `onSurface` text
  (at least 4.5:1 in all four sets) and an "Undo" button at least 48 dp tall.
- Inputs: at least 48 dp tall (Calm 64), 1 dp `outline` border (2 dp `primary` on focus), label always visible above the field, never placeholder-only.
- Errors: `error` text with an error icon and a plain-words message ("Name is needed"), and an
  `errorContainer` banner for form-level errors.

## 11. Not in this file

Screen layouts (`docs/design/mobile/`, `docs/design/web/`), icon artwork, copy per screen, brand and logo.
Hindi strings arrive in v1.1; line heights are generous because Devanagari needs more vertical room than Latin.

## 12. Open questions

- Q1. Dynamic colour: proposed OFF so checked contrast holds. Option: allow for neutral surfaces only. Recommendation: OFF in v1.
- Q2. Hindi digits: Western only. Option: user setting for Devanagari digits in v1.1. Recommendation: Western only, revisit with Hindi-speaking users.
- Q3. Colour-blind review by people: not done. Recommendation: one or two family members with colour-vision deficiency review the status pills and a two-test chart on a phone, if the family has any.
- Q4. Doctor Mode sizes (28 sp body, 56 sp values) are an estimate. Recommendation: test at arm's length with a doctor on a 360 dp phone.
- Q5. Cap extra system font scaling in Doctor Mode at 1.3x? Recommendation: yes; uncapped 200% leaves one value per screen.
- Q6. 12-hour vs 24-hour time. Recommendation: 12-hour default, follow the system 24-hour setting.

## 13. Sources (all accessed 19 Dec 2026)

S7, S8, S10 and S12 concern Noto fonts, which are no longer used (section 5.1); they stay for history.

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
| S14 | Apple, Human Interface Guidelines, Typography, iOS and iPadOS Dynamic Type sizes, "Large (default)" | https://developer.apple.com/design/human-interface-guidelines/typography | Verified 1 Jan 2027, from the page's own data file |
| S15 | Material 3 type scale as shipped in Jetpack Compose | https://raw.githubusercontent.com/androidx/androidx/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/tokens/TypeScaleTokens.kt | Verified 1 Jan 2027; m3.material.io could not be reached |

Not looked up at all (marked UNVERIFIED above): Material Symbols icon names, the Machado et al. matrices,
the Okabe-Ito origin, the Android reduce-motion API, exact `en-IN` output.

## Appendix A. Contrast and colour-vision check (full output)

Generated 22 Dec 2026 by `node docs/design/tools/check-palettes.mjs --tables` (no dependencies; the script
holds a copy of the four sets, so change both together until `packages/ui` holds them and the script reads them).
Pill containers against the page are decorative and not listed.

### A.1 Contrast

| Foreground on background | Need | Cool light | Cool dark | Warm light | Warm dark |
| --- | --- | --- | --- | --- | --- |
| onSurface on surface | 4.5 | 16.81 | 19.05 | 14.40 | 15.62 |
| onSurfaceVariant on surface | 4.5 | 7.09 | 11.19 | 7.31 | 10.11 |
| primary on surface | 4.5 | 6.83 | 12.01 | 9.09 | 10.53 |
| secondary on surface | 4.5 | 6.10 | 12.00 | 5.89 | 10.71 |
| error on surface | 4.5 | 5.94 | 12.37 | 5.72 | 10.96 |
| statusHigh on surface | 4.5 | 5.49 | 7.88 | 5.29 | 6.99 |
| statusLow on surface | 4.5 | 8.02 | 8.06 | 7.72 | 7.14 |
| statusInRange on surface | 4.5 | 5.34 | 9.93 | 5.14 | 8.80 |
| statusUnverified on surface | 4.5 | 7.00 | 12.06 | 6.74 | 10.69 |
| statusSourceDeleted on surface | 4.5 | 11.26 | 7.81 | 10.84 | 6.92 |
| statusNoRange on surface | 4.5 | 10.69 | 15.68 | 10.29 | 13.90 |
| onSurface on surfaceContainer | 4.5 | 18.50 | 15.98 | 16.10 | 14.15 |
| onSurfaceVariant on surfaceContainer | 4.5 | 7.80 | 9.39 | 8.17 | 9.16 |
| primary on surfaceContainer | 4.5 | 7.52 | 10.07 | 10.16 | 9.54 |
| secondary on surfaceContainer | 4.5 | 6.72 | 10.06 | 6.59 | 9.71 |
| error on surfaceContainer | 4.5 | 6.54 | 10.37 | 6.39 | 9.94 |
| statusHigh on surfaceContainer | 4.5 | 6.04 | 6.61 | 5.91 | 6.33 |
| statusLow on surfaceContainer | 4.5 | 8.83 | 6.76 | 8.63 | 6.47 |
| statusInRange on surfaceContainer | 4.5 | 5.88 | 8.33 | 5.75 | 7.97 |
| statusUnverified on surfaceContainer | 4.5 | 7.70 | 10.11 | 7.53 | 9.68 |
| statusSourceDeleted on surfaceContainer | 4.5 | 12.40 | 6.55 | 12.12 | 6.27 |
| statusNoRange on surfaceContainer | 4.5 | 11.76 | 13.15 | 11.50 | 12.60 |
| onSurface on surfaceContainerHigh | 4.5 | 15.49 | 13.60 | 12.93 | 12.20 |
| onSurfaceVariant on surfaceContainerHigh | 4.5 | 6.53 | 8.00 | 6.57 | 7.90 |
| primary on surfaceContainerHigh | 4.5 | 6.30 | 8.58 | 8.16 | 8.22 |
| secondary on surfaceContainerHigh | 4.5 | 5.62 | 8.57 | 5.29 | 8.37 |
| error on surfaceContainerHigh | 4.5 | 5.47 | 8.83 | 5.14 | 8.57 |
| statusHigh on surfaceContainerHigh | 4.5 | 5.06 | 5.63 | 4.75 | 5.46 |
| statusLow on surfaceContainerHigh | 4.5 | 7.39 | 5.76 | 6.94 | 5.58 |
| statusInRange on surfaceContainerHigh | 4.5 | 4.92 | 7.09 | 4.62 | 6.87 |
| statusUnverified on surfaceContainerHigh | 4.5 | 6.45 | 8.61 | 6.05 | 8.35 |
| statusSourceDeleted on surfaceContainerHigh | 4.5 | 10.38 | 5.58 | 9.74 | 5.41 |
| statusNoRange on surfaceContainerHigh | 4.5 | 9.85 | 11.20 | 9.24 | 10.86 |
| outline on surface | 3 | 3.90 | 5.77 | 3.81 | 5.32 |
| outline on surfaceContainer | 3 | 4.29 | 4.84 | 4.26 | 4.82 |
| outline on surfaceContainerHigh | 3 | 3.59 | 4.12 | 3.42 | 4.16 |
| onPrimary on primary | 4.5 | 7.52 | 7.55 | 10.39 | 8.88 |
| onPrimaryContainer on primaryContainer | 4.5 | 12.13 | 9.02 | 13.37 | 9.71 |
| onSecondary on secondary | 4.5 | 6.72 | 7.72 | 6.74 | 7.67 |
| onSecondaryContainer on secondaryContainer | 4.5 | 13.17 | 7.81 | 13.61 | 7.33 |
| onError on error | 4.5 | 6.54 | 7.72 | 6.54 | 7.72 |
| onErrorContainer on errorContainer | 4.5 | 12.77 | 7.24 | 12.77 | 7.24 |
| statusHighOnContainer on statusHighContainer | 8.5 | 12.80 | 10.40 | 12.80 | 10.40 |
| statusHigh on statusHighContainer | 4.5 | 5.15 | 4.73 | 5.15 | 4.73 |
| statusLowOnContainer on statusLowContainer | 8.5 | 13.23 | 9.99 | 13.23 | 9.99 |
| statusLow on statusLowContainer | 4.5 | 7.25 | 4.74 | 7.25 | 4.74 |
| statusInRangeOnContainer on statusInRangeContainer | 8.5 | 13.23 | 9.43 | 13.23 | 9.43 |
| statusInRange on statusInRangeContainer | 4.5 | 5.01 | 5.19 | 5.01 | 5.19 |
| statusUnverifiedOnContainer on statusUnverifiedContainer | 8.5 | 13.16 | 10.25 | 13.16 | 10.25 |
| statusUnverified on statusUnverifiedContainer | 4.5 | 6.57 | 6.49 | 6.57 | 6.49 |
| statusSourceDeletedOnContainer on statusSourceDeletedContainer | 8.5 | 12.91 | 10.10 | 12.91 | 10.10 |
| statusSourceDeleted on statusSourceDeletedContainer | 4.5 | 10.17 | 4.64 | 10.17 | 4.64 |
| statusNoRangeOnContainer on statusNoRangeContainer | 8.5 | 12.89 | 9.35 | 12.89 | 9.35 |
| statusNoRange on statusNoRangeContainer | 4.5 | 9.73 | 8.29 | 9.73 | 8.29 |
| chartSeries1 on surface | 3 | 6.83 | 12.01 | 9.09 | 10.53 |
| chartSeries2 on surface | 3 | 6.58 | 10.89 | 6.33 | 9.65 |
| chartSeries3 on surface | 3 | 3.66 | 5.48 | 3.53 | 4.86 |
| chartSeries4 on surface | 3 | 4.26 | 5.69 | 4.10 | 5.04 |
| chartSeries5 on surface | 3 | 4.28 | 5.73 | 4.12 | 5.08 |
| chartSeries6 on surface | 3 | 5.47 | 8.69 | 5.27 | 7.70 |
| chartSeries7 on surface | 3 | 11.60 | 6.70 | 11.17 | 5.94 |
| chartSeries8 on surface | 3 | 12.97 | 14.65 | 12.49 | 12.99 |
| chartSeries1 on surfaceContainer | 3 | 7.52 | 10.07 | 10.16 | 9.54 |
| chartSeries2 on surfaceContainer | 3 | 7.24 | 9.13 | 7.07 | 8.75 |
| chartSeries3 on surfaceContainer | 3 | 4.03 | 4.60 | 3.94 | 4.40 |
| chartSeries4 on surfaceContainer | 3 | 4.69 | 4.77 | 4.58 | 4.57 |
| chartSeries5 on surfaceContainer | 3 | 4.71 | 4.80 | 4.60 | 4.60 |
| chartSeries6 on surfaceContainer | 3 | 6.02 | 7.29 | 5.89 | 6.98 |
| chartSeries7 on surfaceContainer | 3 | 12.77 | 5.62 | 12.48 | 5.38 |
| chartSeries8 on surfaceContainer | 3 | 14.28 | 12.29 | 13.96 | 11.77 |
| chartSeries1 on surfaceContainerHigh | 3 | 6.30 | 8.58 | 8.16 | 8.22 |
| chartSeries2 on surfaceContainerHigh | 3 | 6.06 | 7.78 | 5.69 | 7.54 |
| chartSeries3 on surfaceContainerHigh | 3 | 3.37 | 3.92 | 3.17 | 3.80 |
| chartSeries4 on surfaceContainerHigh | 3 | 3.92 | 4.06 | 3.68 | 3.94 |
| chartSeries5 on surfaceContainerHigh | 3 | 3.94 | 4.09 | 3.70 | 3.96 |
| chartSeries6 on surfaceContainerHigh | 3 | 5.04 | 6.21 | 4.73 | 6.02 |
| chartSeries7 on surfaceContainerHigh | 3 | 10.69 | 4.78 | 10.03 | 4.64 |
| chartSeries8 on surfaceContainerHigh | 3 | 11.95 | 10.46 | 11.22 | 10.15 |
| chartSeries1 on chartBandFill | 3 | 6.13 | 8.16 | 8.43 | 8.16 |
| chartSeries2 on chartBandFill | 3 | 5.90 | 7.41 | 5.87 | 7.48 |
| chartSeries3 on chartBandFill | 3 | 3.29 | 3.73 | 3.27 | 3.77 |
| chartSeries4 on chartBandFill | 3 | 3.82 | 3.87 | 3.80 | 3.91 |
| chartSeries5 on chartBandFill | 3 | 3.84 | 3.89 | 3.82 | 3.93 |
| chartSeries6 on chartBandFill | 3 | 4.91 | 5.91 | 4.88 | 5.97 |
| chartSeries7 on chartBandFill | 3 | 10.42 | 4.55 | 10.35 | 4.60 |
| chartSeries8 on chartBandFill | 3 | 11.65 | 9.96 | 11.58 | 10.07 |
| outline on chartBandFill | 3 | 3.50 | 3.92 | 3.53 | 4.12 |
| onSurface on chartBandFill | 4.5 | 15.09 | 12.95 | 13.35 | 12.11 |
| onSurfaceVariant on chartBandFill | 4.5 | 6.37 | 7.61 | 6.78 | 7.84 |

### A.2 Status colour distances (OKLab x 100; the same in both palettes)

| Pair | Set | Normal | Protan | Deutan | Tritan |
| --- | --- | --- | --- | --- | --- |
| statusHigh / statusLow | light | 29.0 | 24.8 | 28.7 | 25.0 |
| statusHigh / statusInRange | light | 19.5 | 7.2 | 7.0 | 24.5 |
| statusHigh / statusUnverified | light | 15.9 | 10.6 | 14.5 | 18.3 |
| statusHigh / statusSourceDeleted | light | 21.3 | 21.2 | 21.4 | 17.8 |
| statusHigh / statusNoRange | light | 19.7 | 12.5 | 18.2 | 21.3 |
| statusLow / statusInRange | light | 25.4 | 23.2 | 22.0 | 8.8 |
| statusLow / statusUnverified | light | 15.3 | 14.7 | 15.3 | 7.1 |
| statusLow / statusSourceDeleted | light | 19.2 | 18.8 | 16.7 | 20.7 |
| statusLow / statusNoRange | light | 24.8 | 25.0 | 24.1 | 13.9 |
| statusInRange / statusUnverified | light | 13.0 | 10.7 | 7.8 | 9.6 |
| statusInRange / statusSourceDeleted | light | 27.5 | 25.1 | 15.8 | 25.6 |
| statusInRange / statusNoRange | light | 18.1 | 18.9 | 15.1 | 19.5 |
| statusUnverified / statusSourceDeleted | light | 15.4 | 15.4 | 9.5 | 16.1 |
| statusUnverified / statusNoRange | light | 13.1 | 13.9 | 12.7 | 10.9 |
| statusSourceDeleted / statusNoRange | light | 15.3 | 11.9 | 8.2 | 8.7 |
| statusHigh / statusLow | dark | 30.7 | 27.5 | 29.3 | 30.7 |
| statusHigh / statusInRange | dark | 23.2 | 14.5 | 9.1 | 29.0 |
| statusHigh / statusUnverified | dark | 21.5 | 23.1 | 18.4 | 23.5 |
| statusHigh / statusSourceDeleted | dark | 18.4 | 19.8 | 18.4 | 9.2 |
| statusHigh / statusNoRange | dark | 22.1 | 24.3 | 18.1 | 24.1 |
| statusLow / statusInRange | dark | 22.8 | 21.5 | 21.3 | 6.2 |
| statusLow / statusUnverified | dark | 16.9 | 14.9 | 18.3 | 15.4 |
| statusLow / statusSourceDeleted | dark | 16.6 | 8.9 | 11.3 | 22.0 |
| statusLow / statusNoRange | dark | 31.9 | 29.2 | 33.7 | 26.2 |
| statusInRange / statusUnverified | dark | 15.3 | 10.4 | 10.0 | 11.1 |
| statusInRange / statusSourceDeleted | dark | 25.4 | 17.6 | 10.3 | 20.8 |
| statusInRange / statusNoRange | dark | 18.7 | 11.4 | 16.7 | 21.4 |
| statusUnverified / statusSourceDeleted | dark | 16.1 | 15.6 | 10.7 | 16.0 |
| statusUnverified / statusNoRange | dark | 15.3 | 14.7 | 15.8 | 10.8 |
| statusSourceDeleted / statusNoRange | dark | 27.7 | 27.8 | 24.7 | 19.8 |

### A.3 Series 1 to 8 distances

| Pair | Set | Normal | Protan | Deutan | Tritan |
| --- | --- | --- | --- | --- | --- |
| chartSeries1 / chartSeries2 | cool light | 21.1 | 12.2 | 14.5 | 24.5 |
| chartSeries1 / chartSeries3 | cool light | 27.4 | 10.1 | 18.3 | 27.9 |
| chartSeries1 / chartSeries4 | cool light | 21.0 | 20.5 | 19.7 | 13.1 |
| chartSeries1 / chartSeries5 | cool light | 17.8 | 14.8 | 18.2 | 15.5 |
| chartSeries1 / chartSeries6 | cool light | 23.7 | 14.4 | 12.7 | 16.3 |
| chartSeries1 / chartSeries7 | cool light | 19.0 | 19.3 | 14.4 | 21.2 |
| chartSeries1 / chartSeries8 | cool light | 16.8 | 17.4 | 15.8 | 16.7 |
| chartSeries2 / chartSeries3 | cool light | 20.0 | 21.0 | 18.4 | 14.6 |
| chartSeries2 / chartSeries4 | cool light | 31.6 | 32.1 | 29.8 | 28.4 |
| chartSeries2 / chartSeries5 | cool light | 14.7 | 14.1 | 7.9 | 15.6 |
| chartSeries2 / chartSeries6 | cool light | 24.4 | 25.7 | 23.7 | 12.6 |
| chartSeries2 / chartSeries7 | cool light | 15.5 | 12.0 | 15.4 | 16.2 |
| chartSeries2 / chartSeries8 | cool light | 26.5 | 18.4 | 26.3 | 28.7 |
| chartSeries3 / chartSeries4 | cool light | 21.9 | 12.9 | 18.4 | 24.6 |
| chartSeries3 / chartSeries5 | cool light | 21.9 | 16.3 | 13.1 | 13.0 |
| chartSeries3 / chartSeries6 | cool light | 14.2 | 12.3 | 15.7 | 13.1 |
| chartSeries3 / chartSeries7 | cool light | 31.7 | 29.4 | 29.8 | 29.3 |
| chartSeries3 / chartSeries8 | cool light | 35.9 | 26.2 | 33.9 | 38.3 |
| chartSeries4 / chartSeries5 | cool light | 28.3 | 28.5 | 28.5 | 13.8 |
| chartSeries4 / chartSeries6 | cool light | 14.7 | 9.9 | 7.0 | 17.0 |
| chartSeries4 / chartSeries7 | cool light | 35.1 | 38.2 | 33.7 | 31.5 |
| chartSeries4 / chartSeries8 | cool light | 30.3 | 31.5 | 29.8 | 29.4 |
| chartSeries5 / chartSeries6 | cool light | 28.1 | 26.5 | 23.5 | 7.5 |
| chartSeries5 / chartSeries7 | cool light | 24.4 | 26.0 | 23.0 | 23.7 |
| chartSeries5 / chartSeries8 | cool light | 31.3 | 29.9 | 32.4 | 28.5 |
| chartSeries6 / chartSeries7 | cool light | 29.1 | 29.6 | 26.8 | 19.9 |
| chartSeries6 / chartSeries8 | cool light | 27.6 | 21.8 | 23.9 | 25.9 |
| chartSeries7 / chartSeries8 | cool light | 14.6 | 12.2 | 14.4 | 15.2 |
| chartSeries1 / chartSeries2 | cool dark | 24.0 | 20.1 | 20.8 | 26.2 |
| chartSeries1 / chartSeries3 | cool dark | 32.9 | 30.0 | 18.1 | 39.2 |
| chartSeries1 / chartSeries4 | cool dark | 24.6 | 24.9 | 25.5 | 17.7 |
| chartSeries1 / chartSeries5 | cool dark | 26.6 | 29.0 | 23.7 | 29.0 |
| chartSeries1 / chartSeries6 | cool dark | 12.6 | 12.3 | 11.8 | 9.6 |
| chartSeries1 / chartSeries7 | cool dark | 27.6 | 23.0 | 13.0 | 28.8 |
| chartSeries1 / chartSeries8 | cool dark | 16.9 | 16.5 | 17.2 | 10.9 |
| chartSeries2 / chartSeries3 | cool dark | 25.4 | 26.3 | 21.0 | 16.9 |
| chartSeries2 / chartSeries4 | cool dark | 39.3 | 34.1 | 41.2 | 28.0 |
| chartSeries2 / chartSeries5 | cool dark | 18.4 | 16.1 | 18.6 | 15.4 |
| chartSeries2 / chartSeries6 | cool dark | 22.5 | 10.1 | 16.8 | 25.8 |
| chartSeries2 / chartSeries7 | cool dark | 29.4 | 29.0 | 27.5 | 10.7 |
| chartSeries2 / chartSeries8 | cool dark | 17.1 | 13.7 | 7.9 | 19.8 |
| chartSeries3 / chartSeries4 | cool dark | 29.1 | 19.9 | 23.9 | 33.0 |
| chartSeries3 / chartSeries5 | cool dark | 18.6 | 14.0 | 8.1 | 12.5 |
| chartSeries3 / chartSeries6 | cool dark | 31.1 | 21.2 | 7.0 | 35.1 |
| chartSeries3 / chartSeries7 | cool dark | 12.6 | 13.5 | 12.2 | 11.0 |
| chartSeries3 / chartSeries8 | cool dark | 38.3 | 37.1 | 24.2 | 35.6 |
| chartSeries4 / chartSeries5 | cool dark | 30.4 | 30.0 | 31.2 | 20.8 |
| chartSeries4 / chartSeries6 | cool dark | 25.8 | 24.9 | 25.2 | 9.2 |
| chartSeries4 / chartSeries7 | cool dark | 20.5 | 6.9 | 14.5 | 23.7 |
| chartSeries4 / chartSeries8 | cool dark | 39.9 | 38.9 | 41.0 | 25.0 |
| chartSeries5 / chartSeries6 | cool dark | 18.5 | 17.0 | 12.1 | 23.3 |
| chartSeries5 / chartSeries7 | cool dark | 24.9 | 23.5 | 20.1 | 7.4 |
| chartSeries5 / chartSeries8 | cool dark | 27.5 | 29.4 | 24.2 | 28.2 |
| chartSeries6 / chartSeries7 | cool dark | 29.9 | 20.1 | 11.2 | 25.3 |
| chartSeries6 / chartSeries8 | cool dark | 17.7 | 16.2 | 18.2 | 17.6 |
| chartSeries7 / chartSeries8 | cool dark | 37.8 | 35.4 | 27.3 | 26.1 |
| chartSeries1 / chartSeries2 | warm light | 19.6 | 17.5 | 20.2 | 16.6 |
| chartSeries1 / chartSeries3 | warm light | 24.7 | 19.5 | 24.5 | 26.0 |
| chartSeries1 / chartSeries4 | warm light | 22.8 | 24.3 | 21.3 | 23.5 |
| chartSeries1 / chartSeries5 | warm light | 26.1 | 26.1 | 24.9 | 18.0 |
| chartSeries1 / chartSeries6 | warm light | 16.3 | 14.7 | 14.8 | 14.2 |
| chartSeries1 / chartSeries7 | warm light | 15.0 | 16.2 | 14.5 | 8.6 |
| chartSeries1 / chartSeries8 | warm light | 12.0 | 7.2 | 9.6 | 12.7 |
| chartSeries2 / chartSeries3 | warm light | 20.0 | 21.0 | 18.4 | 14.6 |
| chartSeries2 / chartSeries4 | warm light | 31.6 | 32.1 | 29.8 | 28.4 |
| chartSeries2 / chartSeries5 | warm light | 14.7 | 14.1 | 7.9 | 15.6 |
| chartSeries2 / chartSeries6 | warm light | 24.4 | 25.7 | 23.7 | 12.6 |
| chartSeries2 / chartSeries7 | warm light | 15.5 | 12.0 | 15.4 | 16.2 |
| chartSeries2 / chartSeries8 | warm light | 26.5 | 18.4 | 26.3 | 28.7 |
| chartSeries3 / chartSeries4 | warm light | 21.9 | 12.9 | 18.4 | 24.6 |
| chartSeries3 / chartSeries5 | warm light | 21.9 | 16.3 | 13.1 | 13.0 |
| chartSeries3 / chartSeries6 | warm light | 14.2 | 12.3 | 15.7 | 13.1 |
| chartSeries3 / chartSeries7 | warm light | 31.7 | 29.4 | 29.8 | 29.3 |
| chartSeries3 / chartSeries8 | warm light | 35.9 | 26.2 | 33.9 | 38.3 |
| chartSeries4 / chartSeries5 | warm light | 28.3 | 28.5 | 28.5 | 13.8 |
| chartSeries4 / chartSeries6 | warm light | 14.7 | 9.9 | 7.0 | 17.0 |
| chartSeries4 / chartSeries7 | warm light | 35.1 | 38.2 | 33.7 | 31.5 |
| chartSeries4 / chartSeries8 | warm light | 30.3 | 31.5 | 29.8 | 29.4 |
| chartSeries5 / chartSeries6 | warm light | 28.1 | 26.5 | 23.5 | 7.5 |
| chartSeries5 / chartSeries7 | warm light | 24.4 | 26.0 | 23.0 | 23.7 |
| chartSeries5 / chartSeries8 | warm light | 31.3 | 29.9 | 32.4 | 28.5 |
| chartSeries6 / chartSeries7 | warm light | 29.1 | 29.6 | 26.8 | 19.9 |
| chartSeries6 / chartSeries8 | warm light | 27.6 | 21.8 | 23.9 | 25.9 |
| chartSeries7 / chartSeries8 | warm light | 14.6 | 12.2 | 14.4 | 15.2 |
| chartSeries1 / chartSeries2 | warm dark | 22.7 | 23.4 | 22.5 | 11.4 |
| chartSeries1 / chartSeries3 | warm dark | 24.7 | 27.5 | 20.6 | 26.9 |
| chartSeries1 / chartSeries4 | warm dark | 24.7 | 19.5 | 26.0 | 23.5 |
| chartSeries1 / chartSeries5 | warm dark | 27.5 | 29.3 | 26.2 | 21.1 |
| chartSeries1 / chartSeries6 | warm dark | 23.3 | 14.1 | 14.3 | 19.2 |
| chartSeries1 / chartSeries7 | warm dark | 17.4 | 18.5 | 14.4 | 17.3 |
| chartSeries1 / chartSeries8 | warm dark | 24.9 | 22.0 | 18.3 | 9.7 |
| chartSeries2 / chartSeries3 | warm dark | 25.4 | 26.3 | 21.0 | 16.9 |
| chartSeries2 / chartSeries4 | warm dark | 39.3 | 34.1 | 41.2 | 28.0 |
| chartSeries2 / chartSeries5 | warm dark | 18.4 | 16.1 | 18.6 | 15.4 |
| chartSeries2 / chartSeries6 | warm dark | 22.5 | 10.1 | 16.8 | 25.8 |
| chartSeries2 / chartSeries7 | warm dark | 29.4 | 29.0 | 27.5 | 10.7 |
| chartSeries2 / chartSeries8 | warm dark | 17.1 | 13.7 | 7.9 | 19.8 |
| chartSeries3 / chartSeries4 | warm dark | 29.1 | 19.9 | 23.9 | 33.0 |
| chartSeries3 / chartSeries5 | warm dark | 18.6 | 14.0 | 8.1 | 12.5 |
| chartSeries3 / chartSeries6 | warm dark | 31.1 | 21.2 | 7.0 | 35.1 |
| chartSeries3 / chartSeries7 | warm dark | 12.6 | 13.5 | 12.2 | 11.0 |
| chartSeries3 / chartSeries8 | warm dark | 38.3 | 37.1 | 24.2 | 35.6 |
| chartSeries4 / chartSeries5 | warm dark | 30.4 | 30.0 | 31.2 | 20.8 |
| chartSeries4 / chartSeries6 | warm dark | 25.8 | 24.9 | 25.2 | 9.2 |
| chartSeries4 / chartSeries7 | warm dark | 20.5 | 6.9 | 14.5 | 23.7 |
| chartSeries4 / chartSeries8 | warm dark | 39.9 | 38.9 | 41.0 | 25.0 |
| chartSeries5 / chartSeries6 | warm dark | 18.5 | 17.0 | 12.1 | 23.3 |
| chartSeries5 / chartSeries7 | warm dark | 24.9 | 23.5 | 20.1 | 7.4 |
| chartSeries5 / chartSeries8 | warm dark | 27.5 | 29.4 | 24.2 | 28.2 |
| chartSeries6 / chartSeries7 | warm dark | 29.9 | 20.1 | 11.2 | 25.3 |
| chartSeries6 / chartSeries8 | warm dark | 17.7 | 16.2 | 18.2 | 17.6 |
| chartSeries7 / chartSeries8 | warm dark | 37.8 | 35.4 | 27.3 | 26.1 |

### A.4 High against error

| Pair | Mode | Normal | Protan | Deutan | Tritan |
| --- | --- | --- | --- | --- | --- |
| statusHigh / error | light | 7.4 | 5.4 | 1.1 | 5.3 |
| statusHigh / error | dark | 15.6 | 18.4 | 14.8 | 14.9 |

### A.5 Summary printed by the script

```
cool light status: min distance normal 13.0, protan 7.2, deutan 7.0, tritan 7.1
cool dark status: min distance normal 15.3, protan 8.9, deutan 9.1, tritan 6.2
warm light status: min distance normal 13.0, protan 7.2, deutan 7.0, tritan 7.1
warm dark status: min distance normal 15.3, protan 8.9, deutan 9.1, tritan 6.2
cool light series 1-8: min distance normal 14.2, protan 9.9, deutan 7.0, tritan 7.5
cool dark series 1-8: min distance normal 12.6, protan 6.9, deutan 7.0, tritan 7.4
warm light series 1-8: min distance normal 12.0, protan 7.2, deutan 7.0, tritan 7.5
warm dark series 1-8: min distance normal 12.6, protan 6.9, deutan 7.0, tritan 7.4
89 pairs x 4 sets = 356 contrast checks, plus 16 same-pattern series checks: 0 fail
```
