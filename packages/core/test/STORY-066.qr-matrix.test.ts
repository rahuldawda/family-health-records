// STORY-066 AC2: the QR is built from exactly the link; the matrix is a square with the three finder squares, and the same text gives the same matrix.
import { describe, expect, it } from 'vitest';
import { darkRuns, qrMatrix } from '../src/index.ts';
import { QUIET_ZONE as Q } from '../src/qr-matrix.ts';

const LINK = `https://fhr.example.test/join#t=${'A'.repeat(21)}b-_${'C'.repeat(19)}`;

describe('STORY-066 the invite QR matrix', () => {
  const m = qrMatrix(LINK);
  it('STORY-066 AC2 is square, at least 29 modules with the quiet zone, and has the finder pattern in three corners', () => {
    expect(m.length).toBeGreaterThanOrEqual(29);
    expect(m.every((r) => r.length === m.length)).toBe(true);
    const n = m.length;
    expect(m[0]!.every((x) => !x) && m[Q - 1]!.every((x) => !x)).toBe(true); // the quiet zone is empty
    for (const [r, c] of [[Q, Q], [Q, n - Q - 7], [n - Q - 7, Q]] as const) {
      expect(m[r]!.slice(c, c + 7)).toEqual(Array(7).fill(true));
      expect(m[r + 6]!.slice(c, c + 7)).toEqual(Array(7).fill(true));
    }
  });
  it('STORY-066 AC2 the same link gives the same matrix, another link gives another', () => {
    expect(qrMatrix(LINK)).toEqual(m);
    expect(qrMatrix(`${LINK}x`)).not.toEqual(m);
  });
  it('STORY-066 AC2 darkRuns covers exactly the dark modules', () => {
    for (const row of m) expect(darkRuns(row).reduce((a, [, len]) => a + len, 0)).toBe(row.filter(Boolean).length);
    expect(darkRuns([true, true, false, true])).toEqual([[0, 2], [3, 1]]);
  });
});
