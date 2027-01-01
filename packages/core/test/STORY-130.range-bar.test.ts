// STORY-130 (OD-059; tokens.md 4.3; docs/clinical/range-bar.md): the bar shows where in the range a value is, and how far outside it, up to one range width. Made-up numbers only.
import { describe, expect, it } from 'vitest';
import { RANGE_LINE_SIZES, hasRangeLine, lineRowOf, rangeLineLayout, rangeLineLimits, rangeLineShapes, type RangeLineRow, type RangeLineSize, type Status, type SummaryCard } from '../src/index.ts';

const row = (value: number | string, low: number | null, high: number | null, status: Status, extra: Partial<RangeLineRow> = {}): RangeLineRow =>
  ({ valueText: String(value), unit: 'mg/dL', low, high, rangeUnit: 'mg/dL', refText: null, status, ...extra });
const one = (n: number) => Math.round(n * 10) / 10;

describe('STORY-130 where the mark stands', () => {
  it.each<[number, number, number | null, number | null, Status, RangeLineSize, number, number, number, number, boolean]>([
    [1, 73, 70, 100, 'in_range', 'table', 232, 83.7, 148.3, 91.7, false],
    [2, 85, 70, 100, 'in_range', 'table', 232, 83.7, 148.3, 116, false],
    [3, 97, 70, 100, 'in_range', 'table', 232, 83.7, 148.3, 140.3, false],
    [4, 100, 70, 100, 'in_range', 'table', 232, 83.7, 148.3, 146.3, false],
    [5, 101, 70, 100, 'high', 'table', 232, 83.7, 148.3, 157.4, false],
    [6, 200, 70, 100, 'high', 'table', 232, 83.7, 148.3, 216, true],
    [7, 11.6, 12, 15, 'low', 'table', 232, 83.7, 148.3, 68.6, false],
    [8, 142, null, 100, 'high', 'table', 232, 83.7, 148.3, 180.8, false],
    [9, 22, 40, null, 'low', 'table', 232, 83.7, 221, 49.4, false],
    [10, 500, 40, null, 'in_range', 'table', 232, 83.7, 221, 219, false],
    [11, -3, -2, 2, 'low', 'table', 232, 83.7, 148.3, 61.5, false],
    [12, 0.9, 0.5, 1.1, 'in_range', 'card', 296, 40, 256, 183, false],
    [13, 118, 70, 100, 'high', 'card', 296, 16, 140.5, 222.6, false],
    [14, 6, 12, 15, 'low', 'card', 296, 155.5, 280, 26, true],
    [15, 142, null, 100, 'high', 'card', 296, 0, 132.5, 196.6, false],
  ])('STORY-130 example %i: %f against %s to %s', (_n, value, low, high, status, size, width, start, end, x, arrow) => {
    const at = rangeLineLayout(row(value, low, high, status), width, size)!;
    expect([one(at.segmentStart), one(at.segmentEnd), one(at.markerX), at.beyond]).toEqual([start, end, x, arrow ? status : null]);
    expect([at.openStart, at.openEnd]).toEqual([low === null, high === null]);
  });
  it('STORY-130 20 times the limit looks like 2 times: the end of the bar is a drawing limit', () => {
    expect(rangeLineLayout(row(2000, 70, 100, 'high'), 232, 'table')).toEqual(rangeLineLayout(row(200, 70, 100, 'high'), 232, 'table'));
  });
  it('STORY-130 exactly one range width out has no arrow, a little more has one', () => {
    expect(rangeLineLayout(row(130, 70, 100, 'high'), 296, 'card')!.beyond).toBeNull();
    expect(rangeLineLayout(row(0.3, 0.1, 0.2, 'high'), 296, 'card')!.beyond).toBeNull();
    expect(rangeLineLayout(row(130.1, 70, 100, 'high'), 296, 'card')!.beyond).toBe('high');
  });

  it('STORY-130 30,000 generated rows (fixed seed): the mark keeps its side, stays in the bar, and a higher value never stands further left', () => {
    let seed = 20270101;
    const rnd = (a: number) => ((seed = (seed * 48271) % 2147483647) / 2147483647) * a;
    const side = (v: number, lo: number | null, hi: number | null): Status => (lo !== null && v < lo ? 'low' : hi !== null && v > hi ? 'high' : 'in_range');
    const widths = { table: [168, 190, 216, 232], card: [248, 296, 358, 640], calm: [280, 312, 640] } as const;
    const e = 1e-6;
    const bad: string[] = [];
    let drawn = 0;
    for (let i = 0; i < 30_000; i++) {
      const size = (['table', 'card', 'calm'] as const)[i % 3]!;
      const list = widths[size];
      const width = list[Math.floor(rnd(list.length))]!;
      const m = RANGE_LINE_SIZES[size];
      const lo = i % 5 === 1 ? null : rnd(100) + 0.1;
      const hi = i % 5 === 2 ? null : (lo ?? 0) + 0.01 + rnd(50);
      const unit = lo === null ? hi! : hi === null ? lo : hi - lo;
      const v = Math.round(((lo ?? hi)! + (rnd(8) - 3.5) * unit) * 1e6) / 1e6;
      const at = rangeLineLayout(row(v, lo, hi, side(v, lo, hi)), width, size);
      if (!at) { bad.push(`no bar: ${v} ${lo} ${hi} ${size} ${width}`); continue; }
      drawn++;
      const s = side(v, lo, hi);
      const half = (s === 'in_range' ? m.inside : m.outside) / 2;
      const [a, b] = [at.markerX - half, at.markerX + half];
      const placed = s === 'in_range' ? a >= at.segmentStart - e && b <= at.segmentEnd + e : s === 'high' ? a >= at.segmentEnd + m.gap - e : b <= at.segmentStart - m.gap + e;
      const inBar = a >= (at.beyond === 'low' ? m.arrow : 0) - e && b <= width - (at.beyond === 'high' ? m.arrow : 0) + e && at.segmentStart >= 0 && at.segmentEnd <= width + e;
      const next = Math.round((v + unit * 0.03) * 1e6) / 1e6;
      const then = rangeLineLayout(row(next, lo, hi, side(next, lo, hi)), width, size)!;
      // on a card the band moves with the side in use, so places compare only while the status stays the same; in a table always
      const order = size === 'table' || side(next, lo, hi) === s ? then.markerX >= at.markerX - e : true;
      if (!placed || !inBar || !order) bad.push(`${v} ${lo} ${hi} ${size} ${width} ${JSON.stringify(at)}`);
    }
    expect(bad).toEqual([]);
    expect(drawn).toBe(30_000);
  });
});

describe('STORY-130 which rows have a bar', () => {
  it.each([['6,800', 4000, 10000, '4,000 - 10,000'], ['2,45,000', 150000, 410000, '1,50,000 - 4,10,000']])('STORY-130 a value with thousands commas: %s', (v, low, high, refText) => {
    expect(rangeLineLayout(row(v, low, high, 'in_range', { refText }), 296, 'card')).toEqual(rangeLineLayout(row(v.replaceAll(',', ''), low, high, 'in_range'), 296, 'card'));
  });
  it('STORY-130 a strict "< 200" and a value of 200 is High and stands right at the limit, outside the band', () => {
    const at = rangeLineLayout(row(200, null, 200, 'high', { refText: '< 200' }), 296, 'card')!;
    expect(at.markerX - RANGE_LINE_SIZES.card.outside / 2).toBeCloseTo(at.segmentEnd + RANGE_LINE_SIZES.card.gap);
    expect(at.beyond).toBeNull();
    const low = rangeLineLayout(row(40, 40, null, 'low', { refText: '> 40' }), 296, 'card')!;
    expect(low.markerX + RANGE_LINE_SIZES.card.outside / 2).toBeCloseTo(low.segmentStart - RANGE_LINE_SIZES.card.gap);
  });
  it.each<[string, RangeLineRow]>([
    ['a comma that is not grouping', row('5,5', 1, 10, 'in_range')],
    ['a value with a sign', row('<0.5', 0.1, 1, 'in_range')],
    ['an upper limit of 0', row(1, null, 0, 'high')],
    ['a negative single limit', row(-3, -2, null, 'low')],
    ['limits in the wrong order', row(5, 10, 1, 'in_range')],
    ['a printed H on a number inside', row(85, 70, 100, 'high')],
    ['a printed H on the upper limit of a range that includes it', row(100, 70, 100, 'high')],
    ['another unit', row(85, 70, 100, 'in_range', { rangeUnit: 'mmol/L' })],
    ['a range that could not be read (no limits, words only)', row(85, null, null, 'high', { refText: '4 - 11' })],
    ['words round the range', row(85, 70, 100, 'in_range', { refText: '70 - 100 (Fasting)' })],
    ['a band name', row(7.2, 6.5, null, 'in_range', { refText: 'Diabetic: > 6.5' })],
  ])('STORY-130 no bar: %s', (_name, r) => { expect(hasRangeLine(r)).toBe(false); expect(rangeLineLayout(r, 296, 'card')).toBeNull(); });
  it('STORY-130 no bar where there is no room for one', () => {
    const r = row(85, 70, 100, 'in_range');
    expect(rangeLineLayout(r, 140, 'table')).not.toBeNull();
    expect(rangeLineLayout(r, 139, 'table')).toBeNull();
    expect(hasRangeLine(r)).toBe(true);
    expect(hasRangeLine(null)).toBe(false);
  });
});

describe('STORY-130 the limits under the band and the drawing', () => {
  const limits = (r: RangeLineRow, width = 296, font = 16) => rangeLineLimits(r, rangeLineLayout(r, width, 'card')!, width, font);
  it('STORY-130 each limit is centred on its end of the band', () => {
    expect(limits(row(85, 70, 100, 'in_range')).map((l) => [l.side, l.text, l.x])).toEqual([['low', '70', 40], ['high', '100', 256]]);
    expect(limits(row(142, null, 100, 'high')).map((l) => [l.side, l.text, l.x])).toEqual([['high', '100', 132.5]]);
  });
  it('STORY-130 a long limit stays inside the bar', () => {
    const [low, high] = limits(row(500000, 150000, 410000, 'high'));
    expect(low!.x - low!.width / 2).toBe(0);
    expect(high!.x - low!.x).toBeGreaterThanOrEqual((low!.width + high!.width) / 2 + 8);
  });
  it('STORY-130 two limits that would touch are both left out', () => expect(limits(row(500000, 150000, 410000, 'high'), 296, 32)).toEqual([]));
  it('STORY-130 a converted value: placed by the printed numbers, with the limits its own words show', () => {
    const r = lineRowOf({ code: 'X', valueText: '180', unit: 'mg/dL', low: 77.3, high: 154.7, reportedText: '4.7', reportedUnit: 'mmol/L', printedRange: { low: 2, high: 4, unit: 'mmol/L' }, status: 'high' } as unknown as SummaryCard)!;
    expect([r.valueText, r.low, r.high]).toEqual(['4.7', 2, 4]);
    expect(limits(r).map((l) => l.text)).toEqual(['77.3', '154.7']);
    expect(limits({ ...r, shownLimits: { low: null, high: null } })).toEqual([]);
  });
  it('STORY-130 no track and no edge on a side without a limit; no middle line', () => {
    const draw = (r: RangeLineRow) => rangeLineShapes(rangeLineLayout(r, 296, 'card')!, 296, 'card', r.status);
    expect(draw(row(85, 70, 100, 'in_range')).track).toBe('M0 12H40M256 12H296');
    expect(draw(row(85, 70, 100, 'in_range')).segment).toBe('M255 5H41V19H255Z');
    expect(draw(row(85, null, 100, 'in_range'))).toMatchObject({ track: 'M256 12H296', segment: 'M0 5H255V19H0' });
    expect(draw(row(85, 70, null, 'in_range'))).toMatchObject({ track: 'M0 12H40', segment: 'M296 5H41V19H296' });
  });
  it('STORY-130 the double arrow only beyond one range width, on the side of the mark', () => {
    const draw = (v: number, s: Status) => { const r = row(v, 70, 100, s); return rangeLineShapes(rangeLineLayout(r, 296, 'card')!, 296, 'card', s).arrow; };
    expect(draw(118, 'high')).toBeNull();
    expect(draw(300, 'high')!.match(/M/g)).toHaveLength(2);
    const xs = (d: string) => [...d.matchAll(/[ML]([\d.]+)/g)].map((x) => Number(x[1]));
    expect(Math.min(...xs(draw(300, 'high')!))).toBeGreaterThan(278);
    expect(Math.max(...xs(draw(1, 'low')!))).toBeLessThan(18);
  });
});
