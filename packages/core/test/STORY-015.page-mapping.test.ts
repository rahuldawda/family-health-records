// STORY-015 AC5 (S5-A4): the page numbers stored with a value refer to the STORED (optimised) copy, after pages were removed. The parser reads the optimised file, so its pages are already stored numbers;
// these two functions convert in either direction for the cases that hold original numbers (the review of the removed pages, "Keep this page", a test fixture).
// Module under test: packages/core/src/extraction/removal.ts
//   storedPageNumber(original: number, removed: readonly number[]): number | null    original page minus the removed pages before it; null for a removed page
//   originalPageNumber(stored: number, removed: readonly number[]): number            the page of the original that the stored page came from
//   removed is a list of 1-based original pages, ascending, no duplicates. Invalid input (not whole numbers >= 1) gives null / throws RangeError as written below.
import { describe, expect, it } from 'vitest';
import { originalPageNumber, storedPageNumber } from '../src/extraction/removal.ts';

describe('STORY-015 AC5 stored page numbers', () => {
  it.each([
    [[], 1, 1], [[], 7, 7], [[2], 1, 1], [[2], 3, 2], [[2], 4, 3], [[1], 2, 1], [[1, 3, 4], 2, 1], [[1, 3, 4], 5, 2], [[1, 3, 4], 9, 6],
  ])('STORY-015 AC5 with %j removed, original page %i is stored page %i', (removed, original, stored) => {
    expect(storedPageNumber(original, removed)).toBe(stored);
  });
  it('STORY-015 AC5 a removed page has no stored number', () => {
    expect(storedPageNumber(2, [2])).toBeNull();
    expect(storedPageNumber(4, [1, 3, 4])).toBeNull();
  });
  it.each([[[], 5, 5], [[2], 2, 3], [[1, 3, 4], 1, 2], [[1, 3, 4], 2, 5], [[1, 3, 4], 3, 6], [[5, 6], 4, 4], [[5, 6], 5, 7]])(
    'STORY-015 AC5 with %j removed, stored page %i came from original page %i', (removed, stored, original) => {
      expect(originalPageNumber(stored, removed)).toBe(original);
    });
  it('STORY-015 AC5 the two are inverse for every kept page, the stored numbers are 1..kept without gaps, and order is kept (checked over many removal sets)', () => {
    for (let mask = 0; mask < 256; mask++) {
      const total = 8; const removed = [...Array(total).keys()].map((i) => i + 1).filter((p) => (mask >> (p - 1)) & 1);
      const keptOriginal = [...Array(total).keys()].map((i) => i + 1).filter((p) => !removed.includes(p));
      const stored = keptOriginal.map((p) => storedPageNumber(p, removed));
      expect(stored, `mask ${mask}`).toEqual(keptOriginal.map((_, i) => i + 1));
      keptOriginal.forEach((p, i) => expect(originalPageNumber(i + 1, removed), `mask ${mask} stored ${i + 1}`).toBe(p));
    }
  });
  it.each([[0, []], [-1, []], [1.5, []], [Number.NaN, []]])('STORY-015 AC5 page %j is not a page: null for stored, RangeError for original', (n) => {
    expect(storedPageNumber(n, [])).toBeNull();
    expect(() => originalPageNumber(n, [])).toThrow(RangeError);
  });
});
