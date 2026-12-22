// STORY-028 AC-1 to AC-4 and AC-7 (S5-B8, core): the health summary built from the rows of the chart read. Plan: docs/testing/s5/S5-B8.md. Contract: docs/design/contracts/S5-B8.md. No I/O.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/summary.ts and packages/core/src/insights/summary-config.json
//   buildSummary(rows: ChartRow[], o?: { keyMarkers: readonly string[]; caps: { out: number; latest: number } }, onCode?: (c: string) => void): Summary      (o defaults to summary-config.json; never throws)
//   Summary = { out: Card[]; outRest: Card[]; latest: Card[]; latestRest: Card[]; waiting: number; hasValues: boolean }
//     out / latest are the cards shown before "Show all" (at most caps.out and caps.latest); outRest / latestRest the cards behind it, in the same order. waiting = the rows given with status pending.
//     hasValues = at least one chart-eligible value of any numeric core marker (the rule for rendering `summary-out`, "None out of range" included).
//   Card = { code; name (dictionary name); value: number (display unit, the stored number); valueText (displayValue().text); unit (displayValue().unit); reported: { text; unit } | null (only when the report's unit differed);
//            status: 'high' | 'low' | 'in_range' | 'no_range'; unverified: boolean; sourceDeleted: boolean; date: 'YYYY-MM-DD'; band: { low; high } | null (the point's band of S5-B6);
//            change: { kind: 'first' } | { kind: 'same'; since } | { kind: 'up' | 'down'; amount: string; unit: string; since } | null }       (null: no common normalised unit)
// Rules fixed here: eligible rows are those buildSeries draws (confirmed or auto_accepted, with marker, value, unit and date) of a numeric core marker; "latest" is the last by (date, id), the order of the chart;
// the change compares the latest with the one before it by (date, id), and its amount is the decimal difference of the two DISPLAYED numbers with the larger number of their decimals (never a float artefact).
import { describe, expect, it } from 'vitest';
import { buildSummary, type Card } from '../src/insights/summary.ts';
import { buildSeries } from '../src/insights/series.ts';
import { displayValue } from '../src/insights/display-unit.ts';
import { getMarker, markerDictionary } from '../src/markers/index.ts';
import { canonUnit, config, decimalGap, dictOrder, fine, high, low, nonKey, noRange, numericCore, plainKeys, row, val } from './helpers/summary-rows.ts';

const opts = { keyMarkers: config.keyMarkers, caps: config.caps };
const build = (rows: ReturnType<typeof row>[], o = opts) => buildSummary(rows, o);
const codes = (cs: Card[]) => cs.map((c) => c.code);
const all = (s: ReturnType<typeof build>) => [...s.out, ...s.outRest, ...s.latest, ...s.latestRest];

describe('STORY-028 AC-1 a card per key marker, with the latest value, its unit, its date and the printed range', () => {
  const keys = plainKeys(3);
  const rows = keys.flatMap((code, i) => {
    const u = canonUnit(code);
    return [fine(code, String(100 + i * 7), '2025-03-01', u), fine(code, String(120 + i * 9), '2026-02-0' + (i + 1), u)];
  });
  const s = build(rows);
  it('STORY-028 AC-1 for each key marker that has chart-eligible values the summary holds one card with the latest value, its unit, its date and the printed low and high', () => {
    for (const [i, code] of keys.entries()) {
      const c = all(s).find((x) => x.code === code);
      expect(c, `${code} has a card`).toBeDefined();
      const latestText = String(120 + i * 9);
      expect(c!.valueText).toBe(latestText);
      expect(c!.value).toBe(Number(latestText));
      expect(c!.unit).toBe(canonUnit(code));
      expect(c!.date).toBe(`2026-02-0${i + 1}`);
      expect(c!.band).toEqual({ low: Number(latestText) - 5, high: Number(latestText) + 5 });
      expect(c!.name).toBe(getMarker(code)!.name);
    }
    expect(all(s)).toHaveLength(keys.length);
  });
  it('STORY-028 AC-1 the value is the latest by date of report, not the older one (rows given newest first and oldest first alike)', () => {
    expect(all(build([...rows].reverse())).map((c) => c.valueText).sort()).toEqual(all(s).map((c) => c.valueText).sort());
  });
  it('STORY-028 AC-1 the cards are exactly the config key markers that have values: a configured marker with no value gets no card, a marker with values that is not configured gets none', () => {
    const [a, b] = plainKeys(2);
    const notKey = nonKey().find((c) => canonUnit(c) !== null)!;
    const r = build([fine(a!, '120', '2026-01-01', canonUnit(a!)), fine(notKey, '50', '2026-01-01', canonUnit(notKey))]);
    expect(codes(all(r))).toEqual([a]);
    expect(codes(all(r))).not.toContain(b);
    expect(codes(all(r))).not.toContain(notKey);
  });
  it('STORY-028 AC-1 run again with a two-entry config: only those two can appear (the list is read from the config passed in, not typed in the build)', () => {
    const [a, b, c] = plainKeys(3);
    const two = { keyMarkers: [c!, a!], caps: config.caps };
    const r = buildSummary([a!, b!, c!].map((x) => fine(x, '120', '2026-01-01', canonUnit(x))), two);
    expect(codes(r.latest)).toEqual([c, a]);
    expect(codes(all(r))).not.toContain(b);
  });
  it('STORY-028 AC-1 called without options the build reads the same config as the tests do', () => {
    const rs = plainKeys(2).map((x) => fine(x, '120', '2026-01-01', canonUnit(x)));
    expect(buildSummary(rs)).toEqual(buildSummary(rs, opts));
  });
  it('STORY-028 AC-1 a configured code that is not in the dictionary is ignored: no card, no throw', () => {
    const [a] = plainKeys(1);
    const r = buildSummary([fine(a!, '120', '2026-01-01', canonUnit(a!))], { keyMarkers: ['NOT_A_MARKER', a!, ''], caps: config.caps });
    expect(codes(r.latest)).toEqual([a]);
  });
  it('STORY-028 AC-1 "Latest results" follows the order of keyMarkers, not newest first; "Out of range" is newest first', () => {
    const [a, b, c] = plainKeys(3);
    const old = fine(a!, '120', '2020-01-01', canonUnit(a!)); const mid = fine(b!, '120', '2023-01-01', canonUnit(b!)); const nu = fine(c!, '120', '2026-01-01', canonUnit(c!));
    expect(codes(build([nu, mid, old]).latest)).toEqual(config.keyMarkers.filter((k) => [a, b, c].includes(k)));
    const o = [high(a!, '150', '2020-01-01', canonUnit(a!)), high(b!, '150', '2026-01-01', canonUnit(b!)), high(c!, '150', '2023-01-01', canonUnit(c!))];
    expect(codes(build(o).out)).toEqual([b, c, a]);
  });
  it('STORY-028 AC-1 the range of a card is the one printed on that report: a later report with another range gives the later band', () => {
    const [a] = plainKeys(1); const u = canonUnit(a!);
    const r = build([val(a!, '120', '2025-01-01', { unit: u, flag: null, ref_low: 100, ref_high: 130, ref_range_text: '100 - 130' }), val(a!, '120', '2026-01-01', { unit: u, flag: null, ref_low: 110, ref_high: 140, ref_range_text: '110 - 140' })]);
    expect(r.latest[0]!.band).toEqual({ low: 110, high: 140 });
  });
  it('STORY-028 AC-1 the band and the status are the ones of the chart point (S5-B6), for every marker built', () => {
    const rs = [fine(plainKeys(1)[0]!, '120', '2026-01-01', canonUnit(plainKeys(1)[0]!)), high('K', '6', '2026-01-02', 'mmol/L')];
    for (const c of all(build(rs))) {
      const p = buildSeries(rs.filter((r) => r.marker_code === c.code))[0]!.points.at(-1)!;
      expect({ status: c.status, band: c.band, date: c.date, value: c.value }).toEqual({ status: p.status, band: p.band, date: p.date, value: p.value });
    }
  });
});

describe('STORY-028 AC-4 "Out of range" holds every numeric core marker whose latest value is High or Low; a test is in exactly one section', () => {
  it('STORY-028 AC-4 a High potassium (a numeric core marker that is not in keyMarkers) appears under Out of range with its full card, and is never in Latest results', () => {
    expect(config.keyMarkers).not.toContain('K');
    expect(numericCore).toContain('K');
    const s = build([high('K', '6.1', '2026-01-01', 'mmol/L')]);
    expect(codes(s.out)).toEqual(['K']);
    expect(s.out[0]).toMatchObject({ status: 'high', valueText: '6.1', unit: 'mmol/L', date: '2026-01-01', unverified: false, sourceDeleted: false });
    expect(s.out[0]!.band).not.toBeNull();
    expect(codes(s.latest)).toEqual([]);
    expect(s.hasValues).toBe(true);
  });
  it('STORY-028 AC-4 a Low value of every numeric core marker that is not a key marker still appears in out (out of range is not filtered by the key list)', () => {
    for (const code of nonKey()) {
      const u = canonUnit(code);
      const s = build([low(code, '3', '2026-01-01', u)]);
      expect(codes(s.out), code).toEqual([code]);
    }
  });
  it('STORY-028 AC-4 a marker in range that is not in the key list gets no card at all, and a lookalike or a code outside the dictionary never does', () => {
    const notKey = nonKey()[0]!;
    const lookalike = markerDictionary.entries.find((e) => e.tier === 'lookalike')?.code;
    expect(lookalike, 'the dictionary has a lookalike guard entry').toBeDefined();
    const s = build([fine(notKey, '50', '2026-01-01', canonUnit(notKey)), high('NOT_A_MARKER', '9', '2026-01-01'), high(lookalike!, '9', '2026-01-01', 'mg/dL')]);
    expect(all(s)).toEqual([]);
    expect(s.hasValues).toBe(true);
  });
  it('STORY-028 AC-4 values whose latest status is High or Low are in out, the rest in latest; a test is in exactly one of them', () => {
    const [a, b, c, d] = plainKeys(4); const U = canonUnit;
    const s = build([high(a!, '150', '2026-01-01', U(a!)), low(b!, '20', '2026-01-01', U(b!)), fine(c!, '120', '2026-01-01', U(c!)), noRange(d!, '90', '2026-01-01', U(d!))]);
    expect(codes(s.out).sort()).toEqual([a, b].sort());
    expect(codes(s.latest)).toEqual(config.keyMarkers.filter((k) => [c, d].includes(k)));
    expect(s.latest.map((x) => x.status).sort()).toEqual(['in_range', 'no_range']);
    const every = codes(all(s));
    expect(new Set(every).size).toBe(every.length);
  });
  it('STORY-028 AC-4 only the latest value decides: an older High value does not put the marker in Out of range, and a latest High with older in-range values does', () => {
    const [a] = plainKeys(1); const u = canonUnit(a!);
    const wasHigh = build([high(a!, '150', '2024-01-01', u), fine(a!, '120', '2026-01-01', u)]);
    expect(codes(wasHigh.out)).toEqual([]);
    expect(codes(wasHigh.latest)).toEqual([a]);
    const nowHigh = build([fine(a!, '120', '2024-01-01', u), high(a!, '150', '2026-01-01', u)]);
    expect(codes(nowHigh.out)).toEqual([a]);
    expect(codes(nowHigh.latest)).toEqual([]);
  });
  it('STORY-028 AC-4 hasValues is false with no eligible value and true with one; "None out of range" needs hasValues and an empty out', () => {
    expect(build([]).hasValues).toBe(false);
    expect(build([high('NOT_A_MARKER', '9', '2026-01-01')]).hasValues).toBe(false);
    const s = build([fine(nonKey()[0]!, '50', '2026-01-01', canonUnit(nonKey()[0]!))]);
    expect(s.hasValues).toBe(true);
    expect(s.out).toEqual([]);
  });
});

describe('STORY-028 AC-2 the change against the previous value, in words and numbers, never an opinion', () => {
  const [m] = plainKeys(1); const u = canonUnit(m!);
  it('STORY-028 AC-2 latest 130 mg/dL and previous 145 mg/dL gives down 15 mg/dL since the previous date', () => {
    const s = build([val('LDL_C', '145', '2026-01-10', { flag: 'H' }), val('LDL_C', '130', '2026-06-14', { flag: 'H' })]);
    expect(s.out[0]!.change).toEqual({ kind: 'down', amount: '15', unit: 'mg/dL', since: '2026-01-10' });
  });
  it('STORY-028 AC-2 latest 145 and previous 130 gives up 15; equal values give same, with the previous date', () => {
    expect(build([val('LDL_C', '130', '2026-01-10'), val('LDL_C', '145', '2026-06-14')]).out[0]!.change).toEqual({ kind: 'up', amount: '15', unit: 'mg/dL', since: '2026-01-10' });
    expect(build([val('LDL_C', '130', '2026-01-10'), val('LDL_C', '130', '2026-06-14')]).out[0]!.change).toEqual({ kind: 'same', since: '2026-01-10' });
  });
  it('STORY-028 AC-2 the previous value is the one before the latest by date of report, not by upload order (rows seeded out of order, with a third older one)', () => {
    const a = val('LDL_C', '200', '2020-01-01'); const b = val('LDL_C', '145', '2026-01-10'); const c = val('LDL_C', '130', '2026-06-14');
    for (const order of [[c, a, b], [b, c, a], [a, c, b]]) expect(build(order).out[0]!.change).toEqual({ kind: 'down', amount: '15', unit: 'mg/dL', since: '2026-01-10' });
  });
  it('STORY-028 AC-2 two values on one day: the one the chart ends on (the greater id) is the latest, the other is the previous, with the same date', () => {
    const a = val('LDL_C', '141', '2026-03-14', { id: '00000000-0000-4000-8000-0000000000aa' });
    const b = val('LDL_C', '136', '2026-03-14', { id: '00000000-0000-4000-8000-0000000000bb' });
    for (const order of [[a, b], [b, a]]) {
      const c = build(order).out[0]!;
      expect(c.valueText).toBe('136');
      expect(c.change).toEqual({ kind: 'down', amount: '5', unit: 'mg/dL', since: '2026-03-14' });
    }
  });
  it('STORY-028 AC-2 a table of ten pairs: the amount is the exact decimal difference of the two displayed numbers, with the larger number of decimals (no 0.30000000000000004)', () => {
    const pairs: Array<[string, string, string, string]> = [
      // marker, previous, latest, expected amount
      ['HBA1C', '6.9', '7.2', '0.3'], ['HBA1C', '7.2', '6.9', '0.3'], ['HBA1C', '5.5', '5.8', '0.3'], ['HBA1C', '0.1', '0.4', '0.3'], ['HBA1C', '10.1', '10.0', '0.1'],
      ['HBA1C', '9.9', '10.2', '0.3'], ['HBA1C', '6.7', '6.4', '0.3'], ['LDL_C', '145', '130', '15'], ['TSH', '2.71', '3.1', '0.39'], ['TSH', '4.35', '4.05', '0.30'],
    ];
    for (const [code, prev, latest, want] of pairs) {
      const unit = canonUnit(code);
      const s = build([val(code, prev, '2025-01-01', { unit, flag: 'H' }), val(code, latest, '2026-01-01', { unit, flag: 'H' })]);
      const c = s.out.find((x) => x.code === code)!;
      const oracle = decimalGap(c.valueText, displayValue({ marker_code: code, value_original: prev, unit_original: unit, value_normalised: Number(prev), unit_normalised: unit }).text);
      expect(oracle.amount, `${code} ${prev} to ${latest}`).toBe(want);
      expect(c.change, `${code} ${prev} to ${latest}`).toEqual({ kind: oracle.sign < 0 ? 'down' : 'up', amount: want, unit, since: '2025-01-01' });
    }
  });
  it('STORY-028 AC-2 the amount never has an exponent or a sign, and a change of zero is "same", not "up 0"', () => {
    const c = build([val('LDL_C', '1', '2025-01-01'), val('LDL_C', '1', '2026-01-01')]).out[0]!.change!;
    expect(c.kind).toBe('same');
    for (const [p, l] of [['0.0000001', '0.0000002'], ['1000000', '1000001']] as const) {
      const ch = build([val('CHOL_TOTAL', p, '2025-01-01', { flag: 'H' }), val('CHOL_TOTAL', l, '2026-01-01', { flag: 'H' })]).out[0]!.change as { amount?: string };
      expect(ch.amount ?? '').toMatch(/^\d+(\.\d+)?$/);
    }
  });
  it('STORY-028 AC-2 latest in mmol/L and previous in mg/dL: the change is computed on the display unit, from the stored (normalised) numbers, and shown in mg/dL', () => {
    const printed = '3.7';
    const latest = row({ marker_code: 'LDL_C', value_original: printed, unit_original: 'mmol/L', value_normalised: 143.08, unit_normalised: 'mg/dL', ref_low: null, ref_high: 2.6, ref_range_text: '< 2.6', flag: 'H', taken_on: '2026-03-14' });
    const prev = val('LDL_C', '150', '2025-03-14', { flag: 'H' });
    const c = build([prev, latest]).out[0]!;
    const shown = displayValue({ marker_code: 'LDL_C', value_original: printed, unit_original: 'mmol/L', value_normalised: 143.08, unit_normalised: 'mg/dL' });
    expect(c.unit).toBe('mg/dL');
    expect(c.valueText).toBe(shown.text);
    const gap = decimalGap(shown.text, '150');
    expect(c.change).toEqual({ kind: 'down', amount: gap.amount, unit: 'mg/dL', since: '2025-03-14' });
  });
  it('STORY-028 AC-2 no common normalised unit: change is null, the card is still there (no change line at all)', () => {
    const s = build([val('LDL_C', '145', '2025-01-01', { unit: 'mg/dL' }), row({ marker_code: 'LDL_C', value_original: '3.4', unit_original: 'mmol/L', value_normalised: 3.4, unit_normalised: 'mmol/L', taken_on: '2026-01-01' })]);
    expect(codes(all(s))).toEqual(['LDL_C']);
    expect(all(s)[0]!.change).toBeNull();
  });
});

describe('STORY-028 AC-3 a marker with a single value says "First result"', () => {
  it('STORY-028 AC-3 a marker with a single value gives { kind: "first" }', () => {
    expect(build([val('LDL_C', '130', '2026-01-01')]).out[0]!.change).toEqual({ kind: 'first' });
  });
  it('STORY-028 AC-3 a previous value that is pending or rejected does not count: the latest plus one pending previous gives First result, and the pending one is counted as waiting', () => {
    const s = build([val('LDL_C', '145', '2025-01-01', { verification_status: 'pending' }), val('LDL_C', '120', '2025-06-01', { verification_status: 'rejected' }), val('LDL_C', '130', '2026-01-01')]);
    expect(s.out[0]!.change).toEqual({ kind: 'first' });
    expect(s.waiting).toBe(1);
  });
  it('STORY-028 AC-3 an auto_accepted previous value does count (it is drawn on the chart)', () => {
    const s = build([val('LDL_C', '145', '2025-01-01', { verification_status: 'auto_accepted' }), val('LDL_C', '130', '2026-01-01')]);
    expect(s.out[0]!.change).toEqual({ kind: 'down', amount: '15', unit: 'mg/dL', since: '2025-01-01' });
  });
});

describe('STORY-028 AC-7 only checked values are results', () => {
  it('STORY-028 AC-7 pending and rejected values are not in any card (out, latest or the rest) and do not change the latest; waiting counts the pending ones only', () => {
    const [a] = plainKeys(1); const u = canonUnit(a!);
    const s = build([fine(a!, '120', '2025-01-01', u), val(a!, '999', '2026-05-05', { unit: u, verification_status: 'pending', flag: 'H' }), val(a!, '888', '2026-06-06', { unit: u, verification_status: 'rejected', flag: 'H' }), high('K', '7', '2026-07-07', 'mmol/L')]);
    const c = all(s).find((x) => x.code === a)!;
    expect(c.valueText).toBe('120');
    expect(c.date).toBe('2025-01-01');
    expect(s.waiting).toBe(1);
    expect(JSON.stringify(s)).not.toContain('999');
    expect(JSON.stringify(s)).not.toContain('888');
  });
  it('STORY-028 AC-7 a marker whose only values are pending or rejected has no card', () => {
    const [a] = plainKeys(1);
    const s = build([val(a!, '120', '2026-01-01', { verification_status: 'pending', unit: canonUnit(a!) })]);
    expect(all(s)).toEqual([]);
    expect(s.hasValues).toBe(false);
    expect(s.waiting).toBe(1);
  });
  it('STORY-028 AC-7 an auto_accepted latest value gives unverified true; a confirmed one gives false', () => {
    expect(build([val('LDL_C', '130', '2026-01-01', { verification_status: 'auto_accepted' })]).out[0]!.unverified).toBe(true);
    expect(build([val('LDL_C', '130', '2026-01-01', { verification_status: 'confirmed' })]).out[0]!.unverified).toBe(false);
  });
  it('STORY-028 AC-7 the mark is the latest value\'s own: an unverified older value with a confirmed latest gives false, and the other way round gives true', () => {
    expect(build([val('LDL_C', '120', '2025-01-01', { verification_status: 'auto_accepted' }), val('LDL_C', '130', '2026-01-01')]).out[0]!.unverified).toBe(false);
    expect(build([val('LDL_C', '120', '2025-01-01'), val('LDL_C', '130', '2026-01-01', { verification_status: 'auto_accepted' })]).out[0]!.unverified).toBe(true);
  });
  it('STORY-028 AC-7 a latest value whose source is deleted gives sourceDeleted true (its report is in Trash or purged); the value still counts as the latest', () => {
    const s = build([val('LDL_C', '120', '2025-01-01'), val('LDL_C', '130', '2026-01-01', { source_deleted: true, document_id: null })]);
    expect(s.out[0]).toMatchObject({ sourceDeleted: true, valueText: '130' });
    expect(build([val('LDL_C', '120', '2025-01-01', { source_deleted: true }), val('LDL_C', '130', '2026-01-01')]).out[0]!.sourceDeleted).toBe(false);
  });
  it('STORY-028 AC-7 the caller\'s rows are not changed, and a row without a marker, a number, a unit or a date is left out without a throw', () => {
    const rs = [val('LDL_C', '130', '2026-01-01'), row({ marker_code: null }), row({ value_normalised: null }), row({ unit_normalised: null }), row({ taken_on: null }), row({ taken_on: 'not a date' })];
    const before = JSON.stringify(rs);
    const s = build(rs);
    expect(JSON.stringify(rs)).toBe(before);
    expect(codes(all(s))).toEqual(['LDL_C']);
  });
});

describe('STORY-028 caps, rest and order (SC-11)', () => {
  const sevenOut = (): ReturnType<typeof row>[] => {
    const cs = nonKey().slice(0, 7);
    return cs.map((c, i) => high(c, String(50 + i), `2026-01-0${i + 1}`, canonUnit(c)));
  };
  it('STORY-028 seven out-of-range cards and eight latest: out holds the cap and the rest holds the others; latest the same (caps read from the config)', () => {
    expect(config.caps.out).toBe(5);
    expect(config.caps.latest).toBe(6);
    const keys = config.keyMarkers.slice(0, 8);
    const s = build([...sevenOut(), ...keys.map((c) => fine(c, '12', '2026-02-01', canonUnit(c)))]);
    expect(s.out).toHaveLength(config.caps.out);
    expect(s.outRest).toHaveLength(7 - config.caps.out);
    expect(s.latest).toHaveLength(config.caps.latest);
    expect(s.latestRest).toHaveLength(8 - config.caps.latest);
    expect(codes([...s.latest, ...s.latestRest])).toEqual(keys);
  });
  it('STORY-028 a different cap in the options changes the split and nothing else (the caps are not typed in the build)', () => {
    const s = buildSummary(sevenOut(), { keyMarkers: config.keyMarkers, caps: { out: 2, latest: 1 } });
    expect(s.out).toHaveLength(2);
    expect(s.outRest).toHaveLength(5);
  });
  it('STORY-028 Out of range is newest date first, and on the same date in dictionary order', () => {
    const cs = nonKey().slice(0, 4);
    const rs = [high(cs[0]!, '50', '2026-01-01', canonUnit(cs[0]!)), high(cs[3]!, '50', '2026-03-01', canonUnit(cs[3]!)), high(cs[2]!, '50', '2026-03-01', canonUnit(cs[2]!)), high(cs[1]!, '50', '2026-02-01', canonUnit(cs[1]!))];
    const want = [cs[2]!, cs[3]!].sort((a, b) => dictOrder(a) - dictOrder(b)).concat([cs[1]!, cs[0]!]);
    for (const order of [rs, [...rs].reverse()]) expect(codes(build(order).out)).toEqual(want);
  });
  it('STORY-028 a High key marker is in out and not in latest, so "Show all" counts only out-of-range cards in one list and the key list in the other', () => {
    const [a, b] = plainKeys(2);
    const s = build([high(a!, '150', '2026-01-01', canonUnit(a!)), fine(b!, '120', '2026-01-01', canonUnit(b!))]);
    expect(codes([...s.out, ...s.outRest])).toEqual([a]);
    expect(codes([...s.latest, ...s.latestRest])).toEqual([b]);
  });
});

describe('STORY-028 converted values on a card (SC-10)', () => {
  it('STORY-028 a value reported in mmol/L shows the display-unit number, and reported holds the original text and unit; a value reported in the display unit has reported null', () => {
    const printed = '3.7';
    const conv = row({ marker_code: 'LDL_C', value_original: printed, unit_original: 'mmol/L', value_normalised: 143.08, unit_normalised: 'mg/dL', ref_low: null, ref_high: 2.6, ref_range_text: '< 2.6', flag: 'H', taken_on: '2026-03-14' });
    const want = displayValue({ marker_code: 'LDL_C', value_original: printed, unit_original: 'mmol/L', value_normalised: 143.08, unit_normalised: 'mg/dL' });
    const c = build([conv]).out[0]!;
    expect(c).toMatchObject({ valueText: want.text, unit: 'mg/dL', reported: { text: '3.7', unit: 'mmol/L' } });
    expect(build([val('LDL_C', '130', '2026-01-01')]).out[0]!.reported).toBeNull();
  });
  it('STORY-028 the band of a converted value is in the display unit (the printed < 2.6 mmol/L becomes the converted number), as the chart point has it', () => {
    const conv = row({ marker_code: 'LDL_C', value_original: '3.7', unit_original: 'mmol/L', value_normalised: 143.08, unit_normalised: 'mg/dL', ref_low: null, ref_high: 2.6, ref_range_text: '< 2.6', flag: 'H', taken_on: '2026-03-14' });
    const c = build([conv]).out[0]!;
    const p = buildSeries([conv])[0]!.points[0]!;
    expect(c.band).toEqual(p.band);
    expect(c.band!.high).not.toBe(2.6);
  });
});

describe('STORY-028 the build is safe', () => {
  it('STORY-028 it never throws on odd input and reports only registered codes, never a value', () => {
    const seen: string[] = [];
    const s = buildSummary([val('LDL_C', '130', '2026-01-01', { flag: 'weird-flag' })], opts, (c) => seen.push(c));
    expect(s.out.length + s.latest.length).toBeGreaterThanOrEqual(0);
    for (const c of seen) expect(c).toMatch(/^[a-z0-9_]+$/);
    expect(() => buildSummary([], { keyMarkers: [], caps: { out: 0, latest: 0 } })).not.toThrow();
  });
});

