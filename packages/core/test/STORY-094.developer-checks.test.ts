// Developer checks for S5-B6 (the qa-lead's acceptance files are separate). Synthetic values only; factors are read from the dictionary.
import { describe, expect, it } from 'vitest';
import { addSeries, buildAxis, buildSeries, createChartApi, displayValue, MAX_SERIES, roundHalfAway, SERVER_MAX_MARKERS, statusOf, xOf, type ChartRow } from '../src/index.ts';
import { entryOf } from '../src/extraction/units.ts';

const row = (o: Partial<ChartRow> & { id: string }): ChartRow => ({
  marker_code: 'CHOL_TOTAL', value_normalised: 200, unit_normalised: 'mg/dL', value_original: '200', unit_original: 'mg/dL', ref_low: null, ref_high: null, flag: null,
  taken_on: '2026-01-01', verification_status: 'confirmed', source_deleted: false, ...o,
});
const d = (code: string, v: string, unit: string, target?: string) => {
  const e = entryOf(code)!;
  const f = e.accepted_units.find((u) => u.unit === unit)!.factor_to_canonical ?? 1;
  return displayValue({ marker_code: code, value_original: v, unit_original: unit, value_normalised: Number(v) * f, unit_normalised: e.canonical_unit }, target ? { unit: target } : {});
};

describe('STORY-094 rounding rule of 21 Dec 2026', () => {
  it('STORY-094 AC1: 5.2 mmol/L shows 201 mg/dL, 0.9 mg/dL shows 79.6 umol/L, 180 mg/dL shows 4.65 mmol/L', () => {
    expect(d('CHOL_TOTAL', '5.2', 'mmol/L').value).toBe('201');
    expect(d('CHOL_TOTAL', '5.2', 'mmol/L').unit).toBe('mg/dL');
    expect(d('CREAT', '0.9', 'mg/dL', 'µmol/L').value).toBe('79.6');
    expect(d('CHOL_TOTAL', '180', 'mg/dL', 'mmol/L').value).toBe('4.65');
  });
  it('STORY-094 AC1: an unconverted value keeps the printed decimals; more printed figures give more converted figures', () => {
    expect(d('CHOL_TOTAL', '212', 'mg/dL').value).toBe('212');
    expect(d('GLU_FASTING', '5.60', 'mg/dL').value).toBe('5.60');
    expect(d('CHOL_TOTAL', '5.2000', 'mmol/L').value).toBe('201.08');
  });
  it('STORY-094 AC1: display_decimals wins (HbA1c one decimal, half away from zero)', () => {
    expect(roundHalfAway(6.05, 1)).toBe('6.1');
    expect(roundHalfAway(1.005, 2)).toBe('1.01');
    expect(roundHalfAway(-2.5, 0)).toBe('-3');
    expect(d('HBA1C', '6.04', '%').value).toBe('6.0');
    expect(d('HBA1C', '6.05', '%').value).toBe('6.1');
    expect(d('HBA1C', '48', 'mmol/mol').unit).toBe('%');
  });
  it('STORY-094 AC5: an unlisted unit or an unknown marker is shown as reported with review, never converted', () => {
    const a = displayValue({ marker_code: 'CHOL_TOTAL', value_original: '5.2', unit_original: 'furlong', value_normalised: null, unit_normalised: null });
    expect(a).toMatchObject({ value: '5.2', unit: 'furlong', review: true, converted: false, amount: null });
    expect(displayValue({ marker_code: 'NOPE', value_original: '1', unit_original: 'x', value_normalised: null, unit_normalised: null }).review).toBe(true);
  });
});

describe('STORY-026 and STORY-027 series', () => {
  it('STORY-026 AC-1/AC-3/AC-5: own bands, same-day pair kept, unverified and source-deleted both carried, pending dropped', () => {
    const s = buildSeries([
      row({ id: 'b', ref_high: 150 }), row({ id: 'a', ref_high: 160, taken_on: '2022-05-01', verification_status: 'auto_accepted', source_deleted: true }),
      row({ id: 'c', verification_status: 'pending' }), row({ id: 'd', value_original: '5.2', unit_original: 'mmol/L', value_normalised: 201.084, taken_on: '2026-01-01' }),
    ]);
    expect(s).toHaveLength(1);
    const pts = s[0]!.points;
    expect(pts.map((p) => p.id)).toEqual(['a', 'b', 'd']);
    expect(pts[0]).toMatchObject({ verified: false, sourceDeleted: true, band: { low: null, high: 160 } });
    expect(pts[1]!.band).toEqual({ low: null, high: 150 });
    expect(pts[2]!.band).toBeNull();
    expect(pts[2]!.unit).toBe('mg/dL');
  });
  it('STORY-026 AC-2: flag decides, range second, nothing else (STORY-074)', () => {
    expect(statusOf({ flag: 'H', value: 1, refLow: 0, refHigh: 5 })).toBe('high');
    expect(statusOf({ flag: null, value: 9, refLow: null, refHigh: 5 })).toBe('high');
    expect(statusOf({ flag: null, value: 9, refLow: null, refHigh: null })).toBe('no_range');
    expect(statusOf({ flag: 'Q', value: 9, refLow: 0, refHigh: 5 })).toBe('no_range');
  });
  it('STORY-027 AC-4/6/7: year labels, different unit and series limit refused', () => {
    const s = buildSeries([row({ id: '1', taken_on: '2014-03-01' }), row({ id: '2', taken_on: '2026-09-01' })]);
    const ax = buildAxis(s)!;
    expect(ax.years).toHaveLength(13);
    expect(xOf(ax, s[0]!.points[0]!.t)).toBeLessThan(xOf(ax, s[0]!.points[1]!.t));
    expect(addSeries(['CHOL_TOTAL'], 'HBA1C')).toMatchObject({ ok: false, messageKey: 'chart.differentUnit', markers: ['CHOL_TOTAL'] });
    expect(addSeries(['CHOL_TOTAL', 'TG'], 'HDL_C', { maxSeries: 2 })).toMatchObject({ ok: false, messageKey: 'chart.tooMany' });
  });
  it('STORY-027 AC-7: maxSeries is 4 (provisional), never above the server cap, and a 5th is refused', () => {
    expect(MAX_SERIES).toBe(4);
    expect(SERVER_MAX_MARKERS).toBe(10);
    expect(MAX_SERIES).toBeLessThanOrEqual(SERVER_MAX_MARKERS);
    expect(addSeries(['CHOL_TOTAL', 'TG', 'HDL_C', 'LDL_C'], 'VLDL_C')).toMatchObject({ ok: false, messageKey: 'chart.tooMany' });
  });
  it('STORY-027 AC-5: every allowed series differs by pattern or shape', () => {
    const codes = Array.from({ length: MAX_SERIES }, (_, i) => `M${i}`);
    const styles = buildSeries([], { markers: codes }).map((x) => `${x.style.pattern}/${x.style.shape}`);
    expect(new Set(styles).size).toBe(MAX_SERIES);
  });
});

describe('STORY-013 AC-6 chart read client', () => {
  it('STORY-013 AC-6: POST to rpc/chart_values with the ids in the body only; invalid_markers maps to a message key', async () => {
    const calls: { url: string; method: string; body: string }[] = [];
    const mk = (status: number, json: unknown) => (async (url: string, init: RequestInit) => {
      calls.push({ url, method: String(init.method), body: String(init.body) });
      return new Response(JSON.stringify(json), { status });
    }) as unknown as typeof fetch;
    const ok = await createChartApi({ url: 'https://x.test/', publishableKey: 'k', fetchFn: mk(200, [{ id: 'r1', verification_status: 'confirmed', marker_code: 'TG', raw_text: 'leak' }]) }).chartValues('tok', 'prof-1', ['TG']);
    expect(ok.ok && ok.rows).toHaveLength(1);
    expect(ok.ok && 'raw_text' in ok.rows[0]!).toBe(false);
    expect(calls[0]).toMatchObject({ url: 'https://x.test/rest/v1/rpc/chart_values', method: 'POST' });
    expect(calls[0]!.url).not.toMatch(/TG|prof-1/);
    const bad = await createChartApi({ url: 'https://x.test', publishableKey: 'k', fetchFn: mk(400, { code: 'P0001', message: 'invalid_markers' }) }).chartValues('tok', 'p', ['a']);
    expect(bad).toMatchObject({ ok: false, code: 'invalid_markers', messageKey: 'chart.invalidMarkers' });
  });
});
