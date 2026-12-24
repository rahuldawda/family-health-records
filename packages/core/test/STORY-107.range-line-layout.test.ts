// STORY-107 AC1 to AC4 (tokens.md 4.3): where the marker of the range line sits, and when there is no line.
// Contract for the builder: rangeLineLayout(row, width, markerWidth), exported by @fhr/core, returns null (no line) or
// { markerX, segmentStart, segmentEnd, openStart, openEnd }. markerX is the marker's centre. Synthetic numbers only.
import { describe, expect, it } from 'vitest';
import * as core from '../src/index.ts';

type Status = 'high' | 'low' | 'in_range' | 'no_range' | 'unclear';
interface Row { valueText: string; unit: string; low: number | null; high: number | null; rangeUnit: string; refText: string | null; status: Status }
interface Layout { markerX: number; segmentStart: number; segmentEnd: number; openStart: boolean; openEnd: boolean }
const layout = (row: Row, width = W, marker = M): Layout | null =>
  (core as unknown as { rangeLineLayout: (r: Row, w: number, m: number) => Layout | null }).rangeLineLayout(row, width, marker);

const W = 320;
const M = 20;
const BELOW = 40 - M / 2 - 4;
const ABOVE = W - 40 + M / 2 + 4;
const row = (valueText: string, low: number | null, high: number | null, status: Status, extra: Partial<Row> = {}): Row =>
  ({ valueText, unit: 'mg/dL', low, high, rangeUnit: 'mg/dL', refText: low !== null && high !== null ? `${low} - ${high}` : high !== null ? `< ${high}` : low !== null ? `> ${low}` : null, status, ...extra });

describe('STORY-107 AC1 two limits', () => {
  it.each([['100', 40], ['150', 40 + 0.5 * (W - 80)], ['200', W - 40]])('STORY-107 AC1 %s inside 100 to 200 sits linearly, limits included', (v, x) => {
    expect(layout(row(v, 100, 200, 'in_range'))).toEqual({ markerX: x, segmentStart: 40, segmentEnd: W - 40, openStart: false, openEnd: false });
  });
  it.each(['200.1', '900', '20000'])('STORY-107 AC1 (C1) every value above the range has the same one place: %s', (v) => {
    expect(layout(row(v, 100, 200, 'high'))?.markerX).toBe(ABOVE);
  });
  it.each(['99.9', '3', '0.001'])('STORY-107 AC1 (C1) every value below the range has the same one place: %s', (v) => {
    expect(layout(row(v, 100, 200, 'low'))?.markerX).toBe(BELOW);
  });
  it('STORY-107 AC1 the positions follow the width and the marker width (Calm)', () => {
    expect(layout(row('900', 100, 200, 'high'), 400, 24)?.markerX).toBe(400 - 40 + 12 + 4);
    expect(layout(row('150', 100, 200, 'in_range'), 400, 24)).toMatchObject({ markerX: 200, segmentEnd: 360 });
  });
});

describe('STORY-107 AC2 one limit', () => {
  const span = W - 40 - M / 2;
  it('STORY-107 AC2 upper limit only: open on the left, placed against the limit', () => {
    expect(layout(row('150', null, 200, 'in_range'))).toEqual({ markerX: (W - 40) - (50 / 200) * span, segmentStart: 0, segmentEnd: W - 40, openStart: true, openEnd: false });
    expect(layout(row('200', null, 200, 'in_range', { refText: 'Up to 200' }))?.markerX).toBe(W - 40);
  });
  it('STORY-107 AC2 upper limit only: never further left than half a marker', () => {
    expect(layout(row('-900', null, 200, 'in_range'))?.markerX).toBe(M / 2);
  });
  it.each(['201', '99999'])('STORY-107 AC2 above an upper limit is one fixed place: %s', (v) => {
    expect(layout(row(v, null, 200, 'high'))?.markerX).toBe(ABOVE);
  });
  it('STORY-107 AC2 lower limit only: open on the right, placed from the limit', () => {
    expect(layout(row('60', 40, null, 'in_range'))).toEqual({ markerX: 40 + (20 / 40) * span, segmentStart: 40, segmentEnd: W, openStart: false, openEnd: true });
    expect(layout(row('4000', 40, null, 'in_range'))?.markerX).toBe(W - M / 2);
  });
  it.each(['39', '1'])('STORY-107 AC2 below a lower limit is one fixed place: %s', (v) => {
    expect(layout(row(v, 40, null, 'low'))?.markerX).toBe(BELOW);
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
    ['strict "< 200" and a value of 200 judged High', row('200', null, 200, 'high')],
  ])('STORY-107 AC3 %s: no line', (_name, r) => expect(layout(r)).toBeNull());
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
