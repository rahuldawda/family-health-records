// STORY-107 AC1 to AC4 as changed by STORY-130 (OD-059, tokens.md 4.3): where the marker of the range line sits, and when there is no line.
// Contract for the builder: rangeLineLayout(row, width, size), exported by @fhr/core, returns null (no line) or
// { markerX, segmentStart, segmentEnd, openStart, openEnd, beyond, ... }. markerX is the marker's centre. Synthetic numbers only.
import { describe, expect, it } from 'vitest';
import * as core from '../src/index.ts';

type Status = 'high' | 'low' | 'in_range' | 'no_range' | 'unclear';
interface Row { valueText: string; unit: string; low: number | null; high: number | null; rangeUnit: string; refText: string | null; status: Status }
interface Layout { markerX: number; segmentStart: number; segmentEnd: number; openStart: boolean; openEnd: boolean; beyond: 'low' | 'high' | null }
type Size = 'table' | 'card' | 'calm';
const layout = (row: Row, width = W, size: Size = 'card'): Layout | null =>
  (core as unknown as { rangeLineLayout: (r: Row, w: number, s: Size) => Layout | null }).rangeLineLayout(row, width, size);

const W = 320;
/** Half the upright mark, and the nearest and furthest distance of a triangle's centre from the band, for a card of this width with two limits and with one. */
const HALF = 3;
const NEAR = 3 + 16 / 2;
const TRAVEL = { two: (W - 16 - 6 - 3 - 16 - 18) / 2, one: (W - 6 - 3 - 16 - 18) / 2 };
/** How far beyond the band the marker stands. */
const out = (l: Layout | null) => (l ? (l.markerX > l.segmentEnd ? l.markerX - l.segmentEnd : l.segmentStart - l.markerX) : NaN);
const row = (valueText: string, low: number | null, high: number | null, status: Status, extra: Partial<Row> = {}): Row =>
  ({ valueText, unit: 'mg/dL', low, high, rangeUnit: 'mg/dL', refText: low !== null && high !== null ? `${low} - ${high}` : high !== null ? `< ${high}` : low !== null ? `> ${low}` : null, status, ...extra });

describe('STORY-107 AC1 two limits', () => {
  it.each([['100', 40 + HALF], ['150', W / 2], ['200', W - 40 - HALF]])('STORY-107 AC1 %s inside 100 to 200 sits linearly, limits included', (v, x) => {
    expect(layout(row(v, 100, 200, 'in_range'))).toMatchObject({ markerX: x, segmentStart: 40, segmentEnd: W - 40, openStart: false, openEnd: false, beyond: null });
  });
  it.each([['200.1', 0.001, null], ['250', 0.5, null], ['300', 1, null], ['900', 1, 'high'], ['20000', 1, 'high']] as const)('STORY-107 AC1 (OD-059) above the range the place says how far, up to one range width, then a double arrow: %s', (v, t, beyond) => {
    const l = layout(row(v, 100, 200, 'high'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.two, 6);
    expect(l?.beyond).toBe(beyond);
  });
  it.each([['99.9', 0.001, null], ['50', 0.5, null], ['-3', 1, 'low'], ['-5000', 1, 'low']] as const)('STORY-107 AC1 (OD-059) below the range the same, mirrored: %s', (v, t, beyond) => {
    const l = layout(row(v, 100, 200, 'low'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.two, 6);
    expect(l?.beyond).toBe(beyond);
  });
  it('STORY-107 AC1 the positions follow the width and the size (Calm)', () => {
    expect(layout(row('900', 100, 200, 'high'), 400, 'calm')?.markerX).toBe(400 - 22 - 10);
    expect(layout(row('150', 100, 200, 'in_range'), 400, 'calm')).toMatchObject({ markerX: 200, segmentEnd: 360 });
  });
});

describe('STORY-107 AC2 one limit', () => {
  it('STORY-107 AC2 upper limit only: open on the left, placed against the limit', () => {
    expect(layout(row('150', null, 200, 'in_range'))).toMatchObject({ markerX: HALF + (150 / 200) * (W - 40 - 2 * HALF), segmentStart: 0, segmentEnd: W - 40, openStart: true, openEnd: false, beyond: null });
    expect(layout(row('200', null, 200, 'in_range', { refText: 'Up to 200' }))?.markerX).toBe(W - 40 - HALF);
  });
  it('STORY-107 AC2 upper limit only: never further left than half a marker', () => {
    expect(layout(row('-900', null, 200, 'in_range'))?.markerX).toBe(HALF);
  });
  it.each([['201', 0.005, null], ['300', 0.5, null], ['401', 1, 'high'], ['99999', 1, 'high']] as const)('STORY-107 AC2 (OD-059) above an upper limit the place says how far, up to twice the limit: %s', (v, t, beyond) => {
    const l = layout(row(v, null, 200, 'high'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.one, 6);
    expect(l?.beyond).toBe(beyond);
  });
  it('STORY-107 AC2 lower limit only: open on the right, placed from the limit', () => {
    expect(layout(row('60', 40, null, 'in_range'))).toMatchObject({ markerX: 40 + HALF + (20 / 40) * ((W - 40 - 2 * HALF) / 2), segmentStart: 40, segmentEnd: W, openStart: false, openEnd: true, beyond: null });
    expect(layout(row('4000', 40, null, 'in_range'))?.markerX).toBe(W - HALF);
  });
  it.each([['39', 0.025, null], ['10', 0.75, null], ['-1', 1, 'low']] as const)('STORY-107 AC2 (OD-059) below a lower limit the place says how far: %s', (v, t, beyond) => {
    const l = layout(row(v, 40, null, 'low'));
    expect(out(l)).toBeCloseTo(NEAR + t * TRAVEL.one, 6);
    expect(l?.beyond).toBe(beyond);
  });
});

describe('STORY-107 AC3 no line when it could mislead', () => {
  const ok = row('150', 100, 200, 'in_range');
  it('STORY-107 AC3 control: the base row has a line', () => expect(layout(ok)).not.toBeNull());
  it.each<[string, Row]>([
    ['no printed range', row('150', null, null, 'in_range')],
    ['tiered ranges', { ...row('150', null, 200, 'in_range'), refText: 'Desirable < 200, Borderline 200 - 239, High >= 240' }],
    ['ranges by sex', { ...ok, refText: 'Male 13 - 17, Female 12 - 15' }],
    ['ranges by age', { ...ok, refText: 'Adults 100 - 200; Children 80 - 170' }],
    ['value with <', row('<0.5', 0.1, 1, 'in_range')],
    ['value that is a word', row('Positive', 0.1, 1, 'in_range')],
    ['empty value', row('', 100, 200, 'in_range')],
    ['low equal to high', row('100', 100, 100, 'in_range')],
    ['low above high', row('150', 200, 100, 'in_range')],
    ['a single upper limit of 0', row('0', null, 0, 'in_range')],
    ['a single lower limit of 0', row('1', 0, null, 'in_range')],
    ['another unit', { ...ok, rangeUnit: 'mmol/L' }],
    ['status No range', row('150', 100, 200, 'no_range')],
    ["status Can't tell", row('150', 100, 200, 'unclear')],
    ['High flag on a value inside', row('150', 100, 200, 'high')],
    ['Low flag on a value above', row('250', 100, 200, 'low')],
    ['In range on a value above', row('250', 100, 200, 'in_range')],
    ['High on a value below a lower limit', row('10', 40, null, 'high')],
    ['a negative single limit', row('-3', -2, null, 'low')],
    ['High flag on the upper limit of a range that includes it', row('200', 100, 200, 'high')],
  ])('STORY-107 AC3 %s: no line', (_name, r) => expect(layout(r)).toBeNull());
  it('STORY-107 AC3 (STORY-130) strict "< 200" and a value of 200 judged High: right at the limit, outside', () => expect(out(layout(row('200', null, 200, 'high')))).toBe(NEAR));
});

describe('STORY-107 AC4 the picture never contradicts the word', () => {
  it('STORY-107 AC4 1500 generated rows (fixed seed): inside for In range, above for High, below for Low', () => {
    let seed = 20261223;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const num = () => Math.round((rnd() * 500 - 20) * 10) / 10;
    const statuses: Status[] = ['high', 'low', 'in_range', 'no_range', 'unclear'];
    const bad: string[] = [];
    let drawn = 0;
    for (let i = 0; i < 1500; i++) {
      const kind = Math.floor(rnd() * 3);
      const low = kind === 1 ? null : num();
      const high = kind === 2 ? null : num();
      const near = rnd() < 0.2 ? (rnd() < 0.5 ? low : high) : null;
      const r = row(String(near ?? num()), low, high, statuses[Math.floor(rnd() * statuses.length)]!);
      const l = layout(r);
      if (!l) continue;
      drawn++;
      const inside = l.markerX >= (l.openStart ? 0 : l.segmentStart) && l.markerX <= (l.openEnd ? W : l.segmentEnd);
      const fine = r.status === 'in_range' ? inside : r.status === 'high' ? l.markerX > l.segmentEnd : r.status === 'low' ? l.markerX < l.segmentStart : false;
      if (!fine) bad.push(`${JSON.stringify(r)} -> ${JSON.stringify(l)}`);
    }
    expect(drawn).toBeGreaterThan(150);
    expect(bad).toEqual([]);
  });
});
