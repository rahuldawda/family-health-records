// STORY-132 AC6: the two bars of the look (docs/design/look/components.md section 4) drawn by the rule of STORY-130. Synthetic values only.
import { describe, expect, it } from 'vitest';
import { RANGE_LINE_SIZES, rangeLineLayout, rangeLineShapes, type RangeLineRow, type Status } from '../src/index.ts';

const row = (v: number, low: number | null, high: number | null, status: Status): RangeLineRow => ({ valueText: String(v), unit: 'mg/dL', low, high, rangeUnit: 'mg/dL', refText: null, status });

describe('STORY-132 AC6 the bars of the look', () => {
  it('STORY-132 AC6 a grey band of 4 (big) and 3 (small) on a line of 1', () => {
    const { table, small } = RANGE_LINE_SIZES;
    expect([table.height, table.band, table.track, small.height, small.band, small.track]).toEqual([18, 4, 1, 16, 3, 1]);
  });
  it.each([80, 96])('STORY-132 AC6 a row in range has the whole small bar at %i wide, its mark inside the band and further right for a higher value', (width) => {
    const at = [70, 78, 85, 92, 100].map((v) => rangeLineLayout(row(v, 70, 100, 'in_range'), width, 'small')!);
    const m = RANGE_LINE_SIZES.small;
    for (const a of at) expect([a.trackStart, a.segmentStart, a.segmentEnd, a.trackEnd]).toEqual([0, 8, width - 8, width]);
    for (const a of at) { expect(a.markerX - m.inside / 2).toBeGreaterThanOrEqual(8); expect(a.markerX + m.inside / 2).toBeLessThanOrEqual(width - 8); }
    expect(at.map((a) => a.markerX)).toEqual([...at.map((a) => a.markerX)].sort((a, b) => a - b));
  });
  it('STORY-132 AC6 with one limit the band runs to the end of the bar on the other side', () => {
    expect(rangeLineLayout(row(146, null, 150, 'in_range'), 80, 'small')).toMatchObject({ segmentStart: 0, segmentEnd: 72, openStart: true });
    expect(rangeLineLayout(row(48, 40, null, 'in_range'), 80, 'small')).toMatchObject({ segmentStart: 8, segmentEnd: 80, openEnd: true });
  });
  it('STORY-132 AC6 on the narrowest phone column the big bar is still drawn, with its double arrow far out', () => {
    const at = rangeLineLayout(row(210, 70, 100, 'high'), 142, 'table')!;
    expect(at.beyond).toBe('high');
    expect(rangeLineShapes(at, 142, 'table', 'high').arrow).not.toBeNull();
  });
});
