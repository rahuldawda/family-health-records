# STORY-130: The range bar shows where in the range a value is, and how far outside

- **Role:** a person who looks at a result on Home or in a report.
- **Goal:** the bar shows whether a value is closer to the lower or the upper limit, whether it is just outside or far outside the range, and it is there for every value with one printed range it can be compared with.
- **Reason:** owner, 1 Jan 2027 (OD-059): "the visual is misleading ... If in range, I need to know if it is closer to lower end or higher end. Same with out of range values. If they're way too out of range, the visual should depict it."
- **Linked:** OD-059, REQ-015, REQ-016, REQ-027, REQ-028; STORY-107 (the first bar); `docs/design/tokens.md` 4.3 (the rule and the sizes); `docs/clinical/range-bar.md` (clinical conditions).
- **Release:** v1, web and Android.

## Acceptance criteria
1. **In range. Given** a value inside its printed range, limits included, **then** the mark is slim and upright, stands at the value's true place between the two limits and is whole inside the band. *(unit: `packages/core/test/STORY-130.range-bar.test.ts`)*
2. **Outside. Given** a value above or below the range, **then** a triangle (up High, down Low) stands outside the band, further out the further out the value is, up to one range width; with one limit, up to the limit's own size. *(unit: same file, 15 number examples)*
3. **Far outside. Given** a value more than one range width out, **then** the triangle stands at the end of the bar with a double arrow beyond it. Nothing else changes with distance: no colour, size or word. *(unit: same file)*
4. **Always true. Given** 30,000 generated rows, **then** the mark is on the side the word says, stays in the bar, and a higher value never stands further left: in a table always, on a card while the status stays the same. *(unit: same file)*
5. **Which rows have a bar.** The rule of STORY-107 AC3 stays, with two changes: a value with thousands commas ("6,800", "2,45,000") has a bar, and so has 200 against a strict "< 200" (High, right at the limit). A range with words round it has none until the reader reads it. A value that waits for a person has none. *(unit: same file)*
6. **Limits. Given** a card or Calm, **then** the limits stand under the band's ends; two that would touch are both left out. A table has the range text beside the bar and no limits under it. A converted value has the limits its own words show. *(unit, UI-web, UI-mobile)*
7. **Explained once. Given** a page with at least one bar, **then** `status.barNote` stands on it once; without a bar it is not there. *(UI-web: `apps/web/test/STORY-130.range-bar.test.tsx`; UI-mobile: `apps/mobile/test/STORY-130.range-bar.test.tsx`)*
8. **Where. Given** the Trends list, a check screen, print or the emergency card, **then** there is no bar. *(browser: the STORY-107 specs as amended, `e2e/web/STORY-130-range-bar.spec.ts`)*
9. **No middle line**, and no coloured zones. *(unit: same file)*
10. **Sizes.** Card 24, Calm 28, table row 18, so a row can be 28 high. Calm changes in nothing but the bar, its limits and its explanation. *(UI-web, UI-mobile: same files)*

## Edge cases
- Large text: the bar keeps its height; the limits grow, and go when they would touch. The range text is always there.
- No room (a table bar narrower than 140 px): no bar, the range text stays.
- Two cards cannot be compared by eye: the band is wider when the value is in range. The limits under it and the explanation say so.
- Screen readers: the bar and its limits are hidden; the row already says value, status and range.

## Out of scope
- Ranges with words round them ("70 - 100 (Fasting)"): first the reader must take limits and a status from them, by the list of allowed words in `docs/clinical/range-bar.md` point 5.
- The new laptop tables: they use `look="table"`.
- Sending a far-out value that fits when divided or multiplied by 10 to "Values to check" (point 6): a proposal for the reader.
