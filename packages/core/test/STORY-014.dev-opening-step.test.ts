// STORY-014 (design sec. 136 and 139): where a row picture opens; a comparison sign stays with its number.
import { describe, expect, it } from 'vitest';
import { keepSign, openingStep, rowHidden, rowScrollLeft } from '../src/index.ts';

const STEPS = [1, 1.5, 2, 3];
const row = { x: 0.4, w: 0.2 };

describe('STORY-014 opening a row picture', () => {
  it('STORY-014 opens at the first step at which the row is 16 px tall, at the largest if none', () => {
    expect([20, 16, 11, 8, 6, 2].map((px) => openingStep(px, STEPS))).toEqual([0, 0, 1, 2, 3, 3]);
  });
  it('STORY-014 shows the left end below 200 percent and the middle of the row from 200, never past either end', () => {
    expect([1, 1.5, 2, 3].map((z) => rowScrollLeft(row, 300, 300 * z, z))).toEqual([0, 0, 150, 300]);
    expect(rowScrollLeft({ x: 0, w: 0.2 }, 300, 600, 2)).toBe(0);
    expect(rowScrollLeft({ x: 0.8, w: 0.2 }, 300, 600, 2)).toBe(300);
    expect(rowScrollLeft(row, 600, 900)).toBe(150); // the page pane
  });
  it('STORY-014 says when part of the row is out of view', () => {
    expect(rowHidden({ x: 0, w: 1 }, 300, 300, 0)).toBe(false);
    expect(rowHidden({ x: 0, w: 1 }, 300, 450, 0)).toBe(true);
    expect(rowHidden(row, 300, 600, 150)).toBe(false);
    expect(rowHidden(row, 300, 900, 0)).toBe(true);
  });
  it('STORY-014 a sign and its number are not split', () => {
    expect(keepSign('Report range < 130')).toBe('Report range <\u00a0130');
    expect(keepSign('≥ 40, <= 5 and > 1')).toBe('≥\u00a040, <=\u00a05 and >\u00a01');
    expect(keepSign('70 - 99 mg/dL')).toBe('70 - 99 mg/dL');
  });
});
