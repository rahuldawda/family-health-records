// STORY-014 (design sec. 136-137): a row picture opens with the printed number in view; a comparison sign stays with its number.
import { describe, expect, it } from 'vitest';
import { keepSign, openingStep, rowScrollLeft } from '../src/index.ts';

const STEPS = [1, 1.5, 2, 3];

describe('STORY-014 opening step', () => {
  it('STORY-014 a row too wide to enlarge opens at fit-width, so no part of it is out of view', () => {
    expect(openingStep(0.95, 4, STEPS)).toBe(0);
  });
  it('STORY-014 a small row opens at the first readable step', () => {
    expect(openingStep(0.2, 20, STEPS)).toBe(2);
  });
  it('STORY-014 the readable step is cut back to the largest at which the whole row fits', () => {
    expect(openingStep(0.6, 8, STEPS)).toBe(1);
  });
  it('STORY-014 the picture is scrolled to the row, never past either end', () => {
    expect(rowScrollLeft({ x: 0.4, w: 0.2 }, 300, 600)).toBe(150);
    expect(rowScrollLeft({ x: 0, w: 0.2 }, 300, 600)).toBe(0);
    expect(rowScrollLeft({ x: 0.8, w: 0.2 }, 300, 600)).toBe(300);
  });
  it('STORY-014 a sign and its number are not split', () => {
    expect(keepSign('Report range < 130')).toBe('Report range <\u00a0130');
    expect(keepSign('≥ 40, <= 5 and > 1')).toBe('≥\u00a040, <=\u00a05 and >\u00a01');
    expect(keepSign('70 - 99 mg/dL')).toBe('70 - 99 mg/dL');
  });
});
