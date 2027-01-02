// STORY-133 AC10: a dose keeps its number and unit together; the words are as typed, and a very long run of digits is read quickly.
import { describe, expect, it } from 'vitest';
import { keepDose } from '../src/insights/emergency-look.ts';

describe('STORY-133 AC10 keepDose', () => {
  it.each([
    ['Metformin 500 mg', 'Metformin 500\u00a0mg'], ['1,000 mg', '1,000\u00a0mg'], ['2.5 ml at night', '2.5\u00a0ml at night'], ['0.25mg', '0.25mg'], ['Insulin 10 units, 5 IU', 'Insulin 10\u00a0units, 5\u00a0IU'],
    ['5 mgx', '5 mgx'], ['10,000, mg', '10,000,\u00a0mg'], ['12., g', '12.,\u00a0g'], ['No number mg', 'No number mg'], ['500  mg', '500  mg'],
  ])('STORY-133 AC10 "%s"', (typed, shown) => { expect(keepDose(typed)).toBe(shown); });
  it('STORY-133 AC10 a long run of digits without a unit takes no time', () => {
    const long = '1'.repeat(100_000); const began = performance.now();
    expect(keepDose(long)).toBe(long); expect(performance.now() - began).toBeLessThan(500);
  });
});
