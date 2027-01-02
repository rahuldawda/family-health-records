// STORY-129: the Standard look has the sizes of a regular app, and Calm did not change. The Standard numbers themselves are not pinned here: a new scale is one change, in tokens.ts.
import { describe, expect, it } from 'vitest';
import { gap, gapInCalm, size, sizeInCalm, type, typeCalm, typeCalmClose, typeDoctor, typeInCalm, typeInCalmClose, type TypeStyle } from '../src/tokens.ts';

const numbers = (t: Record<string, TypeStyle>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [v.size, v.lineHeight, v.weight]]));

describe('STORY-129 the Standard look', () => {
  it('STORY-129 AC1 no text is under 12, and a line is never lower than its text (1.2 times for the text that wraps)', () => {
    for (const [k, v] of Object.entries(type)) { expect(v.size, k).toBeGreaterThanOrEqual(12); expect(v.lineHeight / v.size, k).toBeGreaterThanOrEqual(1); }
    for (const k of ['body', 'bodySmall', 'caption', 'label', 'title'] as const) expect(type[k].lineHeight / type[k].size, k).toBeGreaterThanOrEqual(1.2);
  });
  it('STORY-129 AC1 no size is larger than it was, and Calm is at least a quarter larger; the one large number is not text to read (STORY-132)', () => {
    for (const k of (Object.keys(type) as (keyof typeof type)[]).filter((x) => x !== 'hero')) { expect(type[k].size, k).toBeLessThan(typeInCalm[k].size); expect(typeCalm[k].size / type[k].size, k).toBeGreaterThanOrEqual(1.25); }
  });
  it('STORY-129 AC2 everything that is pressed is at least 48 high', () => {
    for (const k of ['target', 'targetMain', 'row', 'tab'] as const) expect(size[k], k).toBeGreaterThanOrEqual(48);
    expect(gap.top).toBeLessThan(gapInCalm.top);
  });
});

describe('STORY-129 AC3 Calm and Doctor are as they were', () => {
  it('STORY-129 AC3 the Calm scale', () => expect(numbers(typeCalm)).toEqual({
    body: [22, 32, 400], bodySmall: [20, 28, 400], caption: [20, 28, 400], label: [20, 28, 500], title: [26, 34, 700], titleLarge: [30, 38, 500], headline: [36, 44, 700], value: [44, 52, 700], hero: [64, 68, 700],
  }));
  it('STORY-129 AC3 where Calm has no size of its own, a person in Calm keeps the former Standard sizes', () => {
    expect(numbers(typeInCalm)).toEqual({
      body: [18, 28, 400], bodySmall: [16, 24, 400], caption: [16, 24, 400], label: [17, 24, 500], title: [20, 28, 700], titleLarge: [26, 34, 500], headline: [32, 40, 700], value: [36, 44, 700], hero: [56, 60, 700],
    });
    expect(numbers(typeCalmClose)).toEqual({ body: [22, 30, 400] });
    expect(numbers(typeInCalmClose)).toEqual({ body: [18, 26, 400], small: [16, 22, 400], title: [22, 30, 700] });
    expect([sizeInCalm, gapInCalm]).toEqual([{ targetMain: 56, row: 72 }, { top: 32, section: 24 }]);
    expect([size.targetCalm, size.rowCalm]).toEqual([64, 80]);
  });
  it('STORY-129 AC3 the Doctor scale', () => expect(numbers(typeDoctor)).toEqual({ body: [28, 40, 400], label: [24, 32, 500], title: [32, 44, 700], headline: [40, 52, 700], value: [56, 64, 700] }));
});
