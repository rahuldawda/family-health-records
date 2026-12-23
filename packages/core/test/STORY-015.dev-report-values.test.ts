// STORY-015 AC-3, AC-7 (S5-B10, contract question 9): which values a report lists, in what order, and what each row says. Synthetic values only.
import { describe, expect, it, vi } from 'vitest';
import { createReportValues, listReportValues, stepZoom, ZOOM_STEPS, type ReviewValue } from '../src/index.ts';

let n = 0;
const value = (o: Partial<ReviewValue> = {}): ReviewValue => ({
  id: `v${++n}`, documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1 + n / 100, 0.8, 0.02], rawText: 'LDL Cholesterol 142 mg/dL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL',
  valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '70 - 100', refLow: 70, refHigh: 100, flag: null, origin: 'parser', status: 'confirmed', ...o,
});

describe('STORY-015 AC-3 the values of one report', () => {
  it('STORY-015 AC-3 checked High or Low first, then checked in page order, then waiting ones in page order; rejected never', () => {
    const rows = [
      value({ id: 'waitingP1', status: 'pending', pageNo: 1 }),
      value({ id: 'inRangeP2', valueOriginal: '80', pageNo: 2 }),
      value({ id: 'highP3', pageNo: 3 }),
      value({ id: 'rejected', status: 'rejected' }),
      value({ id: 'inRangeP1low', valueOriginal: '80', pageNo: 1, bbox: [0.1, 0.9, 0.5, 0.02] }),
      value({ id: 'inRangeP1top', valueOriginal: '80', pageNo: 1, bbox: [0.1, 0.1, 0.5, 0.02] }),
      value({ id: 'lowP1', valueOriginal: '10', status: 'auto_accepted', pageNo: 1 }),
    ];
    expect(listReportValues(rows).map((r) => r.id)).toEqual(['lowP1', 'highP3', 'inRangeP1top', 'inRangeP1low', 'inRangeP2', 'waitingP1']);
  });
  it('STORY-015 AC-3 a waiting value has no status; an accepted one is unverified; a row names the test, value, unit, range, page and box', () => {
    const [ok, auto, wait] = listReportValues([value({ id: 'a' }), value({ id: 'b', status: 'auto_accepted', valueOriginal: '80' }), value({ id: 'c', status: 'pending' })]);
    expect(ok).toMatchObject({ name: 'LDL cholesterol', value: '142', unit: 'mg/dL', range: { kind: 'between', low: 70, high: 100, unit: 'mg/dL' }, state: 'high', unverified: false, waiting: false, pageNo: 1 });
    expect(ok?.box).not.toBeNull();
    expect(auto).toMatchObject({ unverified: true, state: 'in_range' });
    expect(wait).toMatchObject({ waiting: true, state: null });
  });
  it('STORY-015 AC-3 without a dictionary test the printed line names the row; without a box there is no box', () => {
    const [r] = listReportValues([value({ markerCode: null, bbox: null, refLow: null, refHigh: null, refRangeText: 'Negative' })]);
    expect(r).toMatchObject({ name: 'LDL Cholesterol 142 mg/dL', box: null, range: { kind: 'text', text: 'Negative' } });
  });
  it('STORY-015 AC-3 loading, ready and error; an answer for a report that was left is dropped', async () => {
    let answer: (r: { ok: true; values: ReviewValue[] } | { ok: false }) => void = () => {};
    const load = vi.fn(() => new Promise<{ ok: true; values: ReviewValue[] } | { ok: false }>((done) => { answer = done; }));
    const ctl = createReportValues(load);
    const first = ctl.load('d1');
    expect(ctl.state().status).toBe('loading');
    const late = answer;
    const second = ctl.load('d2');
    late({ ok: true, values: [value()] });
    await first;
    expect(ctl.state().status).toBe('loading');
    answer({ ok: false });
    await second;
    expect(ctl.state()).toEqual({ status: 'error', values: [] });
  });
  it('STORY-015 AC-2 the size steps are 100, 150, 200 and 300 percent and stop at each end', () => {
    expect(ZOOM_STEPS).toEqual([1, 1.5, 2, 3]);
    expect([stepZoom(0, -1), stepZoom(0, 1), stepZoom(3, 1)]).toEqual([0, 1, 3]);
  });
});
