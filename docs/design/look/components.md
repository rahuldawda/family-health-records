# The look: colours, type and parts

The written design of STORY-132, chosen by the owner on 1 January 2027. It replaces sections 2 to 6 of `../tokens.md` and the palettes of `../appearance.md` for the Standard look; Calm takes only what section 8 says. 1 px = 1 dp = 1 sp.

**Where the values live:** `packages/ui/src/tokens.ts`, one file for both apps. Nothing else holds a colour or a text size.

| Here | In the code | On the web |
|---|---|---|
| ground | `surface` (also `ground`) | `--color-surface`, `--color-ground` |
| surface | `surfaceContainer` | `--color-surface-container` |
| any other colour | same name: `ink`, `rangeFill`, `cardLit`, `accent` | `--color-ink`, `--color-range-fill`, `--color-card-lit`, `--color-accent` |
| quiet, text, strong, value, title, titlePhone, hero ... | `typeLook.*` | `--look-quiet-size`, `-line`, `-weight`, `-family` |
| the names used before (body, label, headline ...) | `type.*`, the same scale | `--type-body-size` ... |
| space 1 to 9; corners | `space`; `radius.mark`, `.control`, `.surface` | `--space-1` ... `--space-9`; `--radius-control` ... |
| heights, widths, motion, font | `control`, `layout`, `motion`, `fontFamily` | `--control-button`, `--layout-sidebar-wide`, `--motion-press`, `--font-text`, `--font-display` |

The older names (`primary`, `statusHigh`, `outline` ...) stay until every screen has moved and give the look's value for that use: `primary` is ink, `accent` is the filled button. A theme is set by `data-palette` on `<html>` (none: green), light or dark by `data-mode` (none: the device's). `data-preview="wine"` on an element shows that theme's card inside it.

## 1. Colour
Default: green, and the light or dark of the device.
**The theme may colour only these:** the emergency card in all sizes, the one filled button, a ticked box or dot, the logo. Never text, icons, links, focus, charts, bars, status or errors. So Blue can't be read as Low and Wine can't be read as an error. All four have the same lightness (OKLCH).

| Theme | Light: card / button | Card text | Small text | Button text | Dark: card / button | Card text | Small text | Button text |
|---|---|---|---|---|---|---|---|---|
| Green | #12362D / #1B4A3E | 12.21 | 7.54 | 10.02 | #15392F / #275A4B | 11.72 | 7.23 | 7.92 |
| Wine | #4B1E27 / #652A36 | 12.79 | 7.74 | 10.84 | #4F2029 / #793643 | 12.32 | 7.46 | 8.67 |
| Blue | #123149 / #1B4462 | 12.41 | 7.61 | 10.24 | #15344C / #265376 | 11.9 | 7.3 | 8.14 |
| Graphite | #2B302F / #3B4241 | 12.38 | 7.61 | 10.29 | #2D3332 / #495150 | 11.89 | 7.31 | 8.15 |

Text needs 4.5. In dark the button itself is only about 2.2 : 1 against the page; its white words carry it.

| Role | Light | on ground | worst place | Dark | on ground | worst place |
|---|---|---|---|---|---|---|
| ink | #121716 | 16.69 | 14.19 | #EDF1EF | 16.55 | 11.49 |
| ink2 | #48514F | 7.55 | 6.41 | #AEB7B4 | 9.19 | 6.38 |
| ink3 | #5F6866 | 5.29 | 4.5 | #929C99 | 6.68 | 4.64 |
| high | #98471B | 5.95 | 5.06 | #DE9F78 | 8.39 | 5.82 |
| low | #3A5889 | 6.59 | 5.6 | #9DB4DB | 8.97 | 6.23 |
| error | #AE1F2B | 6.39 | 5.43 | #F2918F | 8.28 | 5.75 |
| band | #77827F | 3.66 | 3.11 | #75807D | 4.62 | 3.21 |
| edge | #77827F | 3.66 | 3.11 | #75807D | 4.62 | 3.21 |

Worst place = on ground, surface, hover or pressed. `band` (range) and `edge` (fields, boxes) need 3. `line` and `track` are decoration. `disabled` has no contrast rule.
In range has no colour. Error is always icon + words.

## 2. Type, space, shape
| Name | Size / line | Font | Use |
|---|---|---|---|
| quiet | 13 / 16 | Text 400 | units, dates, labels, disclaimer |
| text, strong | 15 / 20 | Text 400, 500 | everything read; 500 for headings, the chosen one, filled buttons |
| value, title | 24 / 28 | Display | results, page titles, allergies |
| titlePhone | 36 / 44 | Display | the title of the four main pages on a phone: the person's name on Home, Reports, Trends, Family. Every page with Back has 24 |
| hero | 56 / 56 | Display | the one large number |
| blood | 112, 92 on the phone; AB: 88, 72 | Display | blood group |
| signIn | 76 / 80, phone 36 / 44 | Display | the line on sign-in |

At most 4 sizes on a screen (card: 5). Tabular figures everywhere. Telephone numbers: always Text, 24.
Space: 4 8 12 16 24 32 48 64 96. Between groups at least twice the space inside. Corners: 10 controls, 20 surfaces and the card, 4 boxes. Lines 1. Icons: Lucide, 20 with stroke 1.5, 16 with 1.875.

## 3. Parts
| Part | Size | Rules |
|---|---|---|
| Sidebar, words | 208 wide; entry 40 high, 12 inside | Home, Reports, Trends, Family, Activity; at the bottom the fold button and the account. Chosen: full ink, 500, no box. Opens Settings from the account |
| Sidebar, icons | 84 wide; entry 44 x 40 | Name as a tip on hover and focus. The fold button's tip: "Hide words", "Show words" |
| Filled button | 40 high, 16 inside; Android 48 | One per page at most, none on Home |
| Second button (line) | 40 high; phone 48 | A line of 1 in `track`, no fill, corner 10. "Add a report", "Try again" |
| Text button | 40 high, 12 inside; Android 48 | Everything else. Danger: error ink, never filled |
| Button states | | Hover: one step darker. Pressed: another step and 1 down, 120 ms. Focus: 2 px ink, 2 away. Off: pale words, thin line, still focusable with its reason |
| List row | 48 | Hover grey, chosen white (on white: grey) |
| Result row (out of range) | 44 | Name, value 24, unit, bar 196, range, High or Low. Phone: section 9 |
| Small bar row (in range) | 28; phone 48 | Name, value 15, unit, bar 80 |
| Surface | radius 20, 24 inside | Laptop: one per page beside the sidebar, two at most. No box in a box |
| Menu, popover | radius 10, entry 40, Android 48 | Float shadow, the only shadow there is |
| Field | 40 high on a laptop, 48 on a phone and Android; label above, 6 apart | Error: red line, icon and words below |
| Choice | 20 box or dot, row 44, Android 48 | The whole row is pressed |
| Notice | min 48 | Least height 48; 12 above and below, 16 at the sides, 12 between icon and words, icon and words centred top to bottom, so one line stands in the middle. Same on Android and web, phone and laptop. Calm: 16 on all sides. White, icon, words, at most one text button. Error: red icon only. |
| Empty | title 24, one button | No picture, no helper sentence. "Add a report" filled, no "+"; who may not add sees no button |
| Loading | words, then 2 or 3 still grey lines | "Getting the values..." No shimmer |
| Colour choice | 72 x 45 card, name below, 24 apart | Small real cards. Chosen: ink ring and 500. Works at once, no Save |

## 4. Bars and charts
- Place of the mark: the rule of STORY-130 in `packages/core`. Big: table rule, 196 wide (at least 140). Small: card rule, in-range, with mi 3, mo 8, g 2, e 8, side 8, 80 wide. Range part 4 and 3 high, 1 px line beside it. No middle line.
- Mark: triangle up, triangle down, upright stroke. Further than one range outside: double arrow beyond it.
- Exactly on a limit: inside the grey part. No bar without a status, none while a value waits for its check. Unverified: the mark is hollow.
- **"?" beside "Out of range"** opens: "The grey part is the range on the report. A double arrow means further out than the bar can show. A hollow mark means that nobody has checked the value yet. The bar does not show how serious a result is. Don't compare bars of different tests or reports." The same "?" stands beside the first group heading of a report, only when the page draws at least one bar. Print, the doctor's view and Calm keep the sentence in full.
- Small bars show their range on hover, **on keyboard focus** and after a click (in the large panel). Phone: after one tap, on the test page. Spoken: name, value, unit, "in range", range. The bar itself is hidden from screen readers.
- Report table, print, doctor's view and Calm always show the range in numbers.
- Chart: limits are lines in `band`, a pale fill between them. Every point outside its own report's range has its triangle. Unverified: hollow. Another range in older reports: the grey part changes at that date.

## 5. Rules for results (clinical review, 1 Jan 2027: musts)
1. Home says "Latest report, 12 Dec 2026". An older result says "Older, 14 Jun 2026". Every date has its year.
2. Three groups: **Out of range**, **In range**, **No range or not sure**. A result without a status never stands under "In range" and never vanishes. It says why: "No range on report" or "Not sure, see the report".
3. Two kinds of unchecked values. **Unverified**: the app read it with certainty, nobody checked it. It keeps its bar and its High, Low or In range, with a **hollow** mark, and the word "Unverified" stands beside it. **To check**: it still waits. No bar, no High or Low; it is not on Home, only counted ("6 values to check").
4. High and Low always have word and shape. In range: the heading is enough on Home; elsewhere the word stands on each value.
5. Groups and rows keep the order of the report. Never ranked.
6. Short names on Home, full names on the test's page, in Calm, print and for screen readers: Glucose, fasting; Glucose, after meal; Hematocrit (PCV); Vitamin D (25-OH); Red blood cell count; WBC (TLC); Platelet count; Neutrophils %; Bilirubin, total. The rest as drawn. A long name takes two lines, never "…".
7. Ranges: "12 to 15", "under 200", "over 40"; "up to 200" if the report prints that. On check and correct pages: "Report range 12 to 15 g/dL".
8. Units as on the report ("uL", "mcg"). The font has no µ, ² or ≤: Android and browsers take those from the system font.
9. A number on Home that is converted says the paper's: "Report: 5.8 mmol/L", in the small line under the name, in all three groups, and spoken with the row (`reportNote` in `packages/core`). Not where only the spelling of the unit differs ("gm%" and "g/dL").

**Last line of every page with values or the card, also when empty or offline:** "Not a medical device. Numbers can be wrong. Always consult a doctor." and "Read more" (approved words).
**Sign-in:** "We ask only for your name, email and profile picture link." stands directly at the Google button; then "You sign in with Google." is not needed. "To use it you need an invitation from someone in your family." stays.

## 6. Emergency card
| Size | |
|---|---|
| Wide, laptop | 800 x 504, inside 36 |
| Tall, phone | page width less 48 (364 x 577 at 412), inside 24 |
| Long | same width, **grows** |
| Corner, phone Home | 88 x 56, radius 10, touch 88 x 56. Words: "Emergency card", never "Emergency" alone |
| Sign, laptop Home | 32 x 20 in a text button |

- Order, also spoken: name and "Born 2 May 1952"; blood group; allergies; "Emergency contact", name, number, Call; conditions; medicines; "Updated 12 Dec 2026" on its own line beside or below the card.
- Blood group: letters, a **drawn** plus or minus (its line 19% of the sign's width, as strong as the letters; a minus must be seen at a glance), and the words "B positive" (20, phone 17, weight 500). Spoken only: "Blood group: AB negative".
- Long card: 3 or more allergies, one that wraps, a long name or contact, or large text. The rosette shrinks to 128 beside the name, the blood group stands in words at 24, allergies take the full width.
- One entry per line, exactly as typed. Number and unit stay together. Headings count from 3 on: "Allergies, 8".
- **Nothing is ever cut, scrolled inside, or "+3 more".** If one part can't be loaded, the whole card says so.
- Empty field: "Not recorded", full ink. "Unknown" (chosen) is another word. All empty: "No emergency card yet", no card.
- Conditions and medicines beside the card, below it when narrow. Phone: one under the other as soon as one does not fit its half; Call stays at the bottom while the page scrolls.
- Surface: one flat colour. Edge: light line on top, dark side 3 below (2 on the corner card). Rosette: the rosette (small: its simpler form) drawn twice, dark 0.8 lower right, then in `cardPrint`. One colour, no fade; no shadow under the card. Lines 0.7. The curves stay inside the drawing on all four sides.

## 7. Fonts
| File | For | Made from |
|---|---|---|
| `apps/web/src/fonts/instrument-sans.woff2`, 29 KB | web, 400 and 500 | @fontsource-variable/instrument-sans, unchanged |
| `apps/web/src/fonts/fhr-display.woff2`, 24 KB | web | Newsreader, size axis 72, weight 430 |
| `apps/mobile/assets/fonts/FHRText-Regular.ttf`, `FHRText-Medium.ttf`, 36 KB each | Android | Instrument Sans, 400 and 500 |
| `apps/mobile/assets/fonts/FHRDisplay-Regular.ttf`, 54 KB | Android | as the web file |

Made with fonttools. Licence: OFL 1.1; both texts stand beside the files and ship on the licences page. **Reserved names:** the licence files in the npm packages and the copyright lines in the fonts declare no Reserved Font Name (the team lead checked the same at Google Fonts and the Newsreader project). Our changed cuts have names of their own all the same. Latin letters only: other scripts fall back to the system font.

## 8. Calm
Takes over the colours, the themes, the card's surface, the status marks, the bar (the grey band, 8 high) and the icons (OD-068; the pill with an icon is now Doctor Mode's only). Its sizes, spaces, corners, lines, layout and font (the device's) stay as they are: the owner wants Calm unchanged.

## 9. Phone
- Bottom bar: Home, Reports, Add, Trends, Family. Chosen: ink and 500. Its words stop growing at 17.
- Settings and Activity: press the name on Home, then choose. Own account: also the initials at the top of Family. The emergency card is one tap from Home and from a person's page.
- Sides 24, under 390 wide 16. Groups 32 apart.
- A result out of range has three columns: name 136, bar, number 64 (at 360: 130 and 56). Numbers right-aligned and tabular. In range: name 136, bar 96, number. From about 1.5 times text size the parts stand under each other.
- A number with more than 6 characters takes 30 from the bar. Limits that would touch become one line, "1,50,000 to 4,10,000".
- The card is short with up to 2 allergies of one line each. Otherwise it is long and grows; nothing scrolls inside it.
- Unverified: hollow mark, bar and the word. A value that waits for a check is not on Home.

**On the phone as built (Android, 1 January 2027)**, where the drawings left something open:
- A bar that does not fit beside its number (a long number, or 320 wide) stands on its own line under the row, at the place and in the width section 13 gives. A result with a range never loses its bar.
- A report: the row of a value opens a sheet with the number, "See on report" and "Correct". Each page is a button, "Page 1 of 3", with the sign of a file; a page is read only when it is opened.
- Activity keeps its whole sentences, with the initials before them and the date under them.
- Values are still checked one at a time; the page with ticks for a whole report is not built. Its groups (look closely, new, read clearly) need their own story.
- The person's page has no way to the emergency card, Reports and Trends yet, and no birth date: the app does not read it there.
- Large text on a short phone (less than 480 high at the person's text size): sign-in and the lock leave the blank card out.
- Doctor's view is not drawn; it has the old shapes.

**On the web as built (STORY-133, 2 January 2027)**, where the drawings left something open:
- Phone, a report: its pages are buttons ("Page 1 of 3"), not small pictures. A press on a value opens "See on report" and "Correct" under the row.
- Laptop, a report: the paper is read when the report opens, so the activity log has one "opened" for each visit. The paper keeps its full brightness in dark mode.
- "Add a report" is a page on a laptop. Once a file is chosen the sidebar is seen and off, and "Cancel" stands in the top line. The name of the file is not shown.
- Family: "More" opens the page of the person; there is no count of reports.
- Trends: no search; the groups are the headings. Inside a report the values stand in the order of the test list, not of the paper.
- Checking a whole report (STORY-127) is in the look on a laptop and a phone; its words are the ones of that story ("On the paper", "What the app read", "Are they the same?"), which are longer than in the drawings.
- Calm (OD-068): the card, its way on Home, a status as sign and word, the grey bar the line icons of the tabs, its top line, "Check 6 values" and its lists are as in the drawings 20-calm-*. Kept from before: "See on report" under a result on Home, "7 out of range" on a report in the list, and the chart of a test with its marks, its list and "More". Android keeps its top bar and lists.
- The colours for lines 2 to 8 of a chart are the ones from before.

## 10. One word for one thing (phone and laptop)
| Where | Use | From |
|---|---|---|
| Sign-in button | **Continue with Google** in Google's dark version, the same in every theme and on light and dark pages: fill #131314, a line of 1 inside it #8E918F, words #E3E3E3, medium, 14 on 20, in our font; Google's sign in its four colours, never stretched. `googleButton` in `packages/ui` | https://developers.google.com/identity/branding-guidelines, read 2 January 2027 |
| Invite | Title `Invite to join family "Rao"`. Line: "Asha invited you. 4 people have joined." Then "This invite is for someone 18 or older." and "Next: a few short pages about your privacy, then sign in with Google." Buttons "Join", "Not now". No box. No inviter or no number: leave that sentence out | STORY-121; last line less-text F30 |
| Settings, headings | **Colour**, **Light or dark**, **Size and layout** | design manager |
| Light or dark | **Same as device**, Light, Dark. Start: Same as device | today's app |
| Could not load results | "This did not load." and "Try again" | shorter words of 1 Jan 2027 (STORY-122) |
| No internet | "Offline. This page needs a connection." and "Try again" | today's app |
| No internet, phone only | "The emergency card opens without it." Only if this person's card is saved on the phone | design manager |
| No permission | The reason, when known: "Only the owner or a caregiver can add reports for Lakshmi." Else "You cannot see this page" | today's app |
| Type of report | **Scan or imaging report**, never "Scan" | today's app |
| People | Two letters in the circle ("AR"), the name always beside it or as a tip. Changes STORY-121, AC4 (one letter) | design manager |
| Number of values | **"6 values to check"** counts only values that wait. What the app read clearly is Unverified: it is counted only on the page "Check values". A report with 2 waiting and 22 unverified says "2 values to check" everywhere | design manager |
| Example of an unverified value in pictures | Total cholesterol and Uric acid. LDL and HDL stay under "Look closely", so they are not on Home | |

**Many unverified values** (Home after the first report; NOT BUILT: the clinical specialist has still to agree, so the word stands on each row). If every row under a heading is unverified, the heading says it once: "Out of range", then "All unverified" in second ink. The rows keep their hollow marks, and the screen reader still says "unverified" on each. If one row is checked, the word stands on each unverified row again. The clinical specialist must agree.

## 11. Laptop pages and logo
- Home: list, 32 apart, panel 440. Any of the 28 rows fills the panel, by click or arrow keys. Under 1,200 px: panel 340, range under the bar, in range in two columns, sidebar small.
- Report: list and paper 468 wide; the paper stays while the list scrolls. The chosen row is framed on the paper; "Correct" stands above it.
- Family uses the same pattern: list and white panel.
- **Under 1,200 px** (drawn at 1,024, files with `1024`; no page scrolls sideways): sidebar starts folded. Conditions and medicines go below the card. Report: the range stands under the bar, paper 360. Trends: 4 columns, headings above. One test: results below the chart.
- Home after the first report: `01-home-first-report`. One result only: the chart shows one mark and its date.
- Check values: nothing is ticked at the start; `06-check-ticked` shows the bar after two ticks. Group button: "All 8 match: tick them".
- Sign-in and invite: the blank card 320 wide, line 76, buttons side by side. The Google button has Google's own colours (section 10), not the theme's.
- Logo: a ring woven from the card's rosette. 24 px: 2 lines (`mark-24`, `icon-24`); 48 px: 3 lines; 512 px: 8 fine lines. Use the version made for the size, never a scaled one. Android: `android-foreground`, `-background`, `-monochrome`. The app icon stays green in every theme.

## 12. Open
- A real phone, 200% text on a device, screen readers: not checked.
- More than one line in a chart: the look has no colours for lines 2 to 8, so they keep the ones they had.

## 13. One answer for Android and website
Decided by the design-manager on 2 January 2027 after the audits of both built apps. Where an older line in this file says something else, this section wins. Calm keeps its shapes, sizes and sentences unless a row names it.

| Part | Both |
|---|---|
| Notice | White, corner 10, least 48, 12 and 16 inside, icon 20, one line centred. Calm: 16 all round |
| Load error | No box. Red icon 20 and "This did not load." 15/20 in 500, 16 below it "Try again" as a line button, as wide as its words, also at phone width. Once per page |
| Offline | When the notice stands at the top, the page shows only "Try again". The wifi icon, never a typed sign |
| Second button | A thin line of 1 in `track`, no fill, corner 10. Grey is only for a button that is switched off |
| Button height | 48 on a phone, 40 on a laptop |
| Page title | On a phone (Android, and the website at phone width): 36 on the four main pages (Home, Reports, Trends, Family), 24 on every page with Back, Settings too. On a laptop every page title is 24. One exception: the emergency card's page has "Emergency card" 15/20 in 500, ink, beside the arrow, because the name on the card is the title |
| Back | The arrow. A word beside it only when it names the page you go back to. "Back" is spoken, not written. Android may keep the title under the arrow, the website beside it |
| Arrow at a row's end | Lucide, 16, its point on the page's edge |
| Large number with a bar | The bar goes on its own line, starts where the bar column starts, and is as wide as that column, at least 140. Not full width: its grey part stands under the others, and at 320 all rows look alike. At least 8 between bar and number otherwise |
| Card's shadow | None. The light line and the dark edge of 3 make it an object |
| Colour fade in the pattern | None. `cardPrint` alone |
| Pattern | On the large card, on sign-in and on the invite. Not on the small card of a phone's Home, not on the lock page. The colour samples in Settings keep it |
| Plus and minus of the blood group | As strong as the letters: line 19% of the sign's width |
| Empty page | Title 24, one filled "Add a report", no "+". Who may not add sees no button |
| Loading | Words, then still grey lines in the shape of the rows |
| Person sheet | Tick at the right, no word "Selected", no lines between rows |
| Trend with one result | No drawing below two results |
| Trends, a group | The heading of a group opens the chart of its tests and has the small arrow (16) after it. A group without such a chart has no arrow. No row of buttons. "Find a test" stays on both: label 13, 6 above the field |

**Dates that open a paper** (clinical-data-specialist and team lead, 2 January 2027; replaces the underline):
- No underline. A small arrow (16) stands right after **every** date that opens a paper, the newest one too, and clearly nearer to the date than to the value.
- The other half of the row, which opens the details, has no arrow. A deleted report: no arrow, no link.
- Still a link for the screen reader: "See on report: Hemoglobin, 12 Dec 2026". The arrow is not spoken.
- Website: the underline comes back on hover and on keyboard focus.
- "See on report" stays in words in the details of a result.

**Shorter words on reports and checks** (clinical-data-specialist, 2 January 2027):
| Page | Goes | Stays |
|---|---|---|
| A report | "9 values are in Trends", "1 value is waiting to be checked", "were read, they are waiting" | "2 values cannot show in Trends", nothing read, could not be read, no date. "1 value to check" as plain text where there is no button. "To check" and "Unverified" on the rows |
| Check values | "The app is not sure about these.", the line under "New tests", "Nothing is saved until you press Save." | "Tick the rows that match your paper.", "For Lakshmi", the line of each row that says what to check. Leaving with ticks asks: "3 ticked values are not saved." |
| Saved | "The app read 28 values from this report.", "3 values are waiting to be checked..." | "25 values in Trends, unverified. Compare them with your own copy." and "1 blank page removed". Every line that says something is missing. The filled button says "Check 3 values", "Done" is words. Who may not check sees "3 values to check" |
| A report, under the bars | The paragraph about the bars | "?" beside the first group heading, see section 4 |
