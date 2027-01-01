# STORY-132: the new look

**As** a family member, **I want** the app and the website to look calm and well made, in a colour I choose, **so that** I like to use them.

Owner, 1 January 2027: an elegant look with elegant colours, spacing and type; the colour can be chosen; Home does not open on the emergency card; Calm is not changed. Design: `docs/design/look/components.md` (sections in brackets below).

Builds on STORY-129 (sizes) and uses the rule of STORY-130 (range bar).

## Acceptance criteria
1. **Colours (1).** Every pair of words and ground reaches 4.5 to 1, every line that carries meaning 3 to 1, in all four themes, light and dark. Colours are written in `packages/ui` only.
2. **The theme's reach (1).** A theme changes the emergency card, the filled button, a ticked box or dot and the logo. Words, icons, links, focus, charts, bars, status and errors are the same in every theme. In range has no colour.
3. **Type, space, shape (2).** The scale, spaces, corners and lines of section 2. Words follow the device's text size to 200%. At most four sizes on a screen, five with the card.
4. **Choosing a colour (3).** Green (default), Wine, Blue, Graphite, each with a small real card. It works at once, is kept on this device and survives signing out. Someone who had Cool or Warm gets Green and keeps light or dark.
5. **Parts (3).** Buttons, rows, fields, choices, notices, empty and loading as in section 3; at most one filled button on a page, none on Home; every target at least 48 on Android and at phone width. A button that is off says why.
6. **Results (4, 5).** Three groups on Home: Out of range, In range, No range or not sure; in the order of the report; no result vanishes. High and Low have a word and a shape. Unverified stands in words. The newest report's date, and "Older" or the date on a result from an older one. The "?" opens the explanation of the bars. The disclaimer closes every page with values or the card.
7. **Emergency card (6).** The card in its short and long form. Nothing is cut, scrolled inside or counted away. Empty says "Not recorded"; "Unknown" is another word. The blood group is spoken in words. It opens without internet as before.
8. **Calm (8).** Only colours, themes, the card's surface and the status marks follow. Sizes, spaces, corners, layout and font stay, measured against the version before.
9. **Fonts (7).** Our own files, none fetched from elsewhere; both licence texts are on the licences page. Other scripts come from the device.
10. **Phone (9).** The bottom bar Home, Reports, Add, Trends, Family; Settings and Activity from the name on Home.

## Tests
| Where | Criteria |
|---|---|
| `packages/ui/test/STORY-132.look-tokens.test.ts` | 1, 2, 3, 8 |
| `packages/core/test/STORY-132.theme-choice.test.ts` | 4 |
| `apps/web/test/STORY-132.look-css.test.ts` | 1, 2, 4, 8, 9 |
| `apps/mobile/test/STORY-132.look.test.tsx` | 3 to 10 |

Changed protected assertions: `docs/testing/s5-protected-amendments/amend-s132-new-look.mjs` (unit tests; after amend-s129 and amend-s130) and `amend-s132-flows.mjs` (Android flows). Each has `--check`; the team lead applies them.
