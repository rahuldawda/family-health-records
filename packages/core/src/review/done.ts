// STORY-014 AC-1: the state Values to check shows when nothing waits. It says only what is true about this person's loaded values (design ruling s5-b9-a11, part 2; S5-A12 rule 8).
export interface CheckedCounts { confirmed: number; rejected: number }
/** `some`: "All done." and the line about what shows in Trends; `plain`: "All done." with no line; `none`: nothing was ever checked. */
export type DoneKind = 'some' | 'plain' | 'none';

// The line is the one true for every checked value. "Your checked values are on your charts." (and the line naming another person) may come back
// once core can say whether each confirmed value is dated and can be drawn: the check beside `buildSeries` that S5-A12 adds.
export function doneKind(s: { checked: CheckedCounts; answered: number }): DoneKind {
  if (s.checked.confirmed > 0) return 'some';
  return s.checked.rejected > 0 || s.answered > 0 ? 'plain' : 'none';
}
