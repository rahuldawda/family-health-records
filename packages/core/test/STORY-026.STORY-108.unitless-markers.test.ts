// STORY-026 and STORY-108: ratios and pH have no unit. They are stored under one word per marker, drawn on one line however the report printed the unit, and always wait for a person.
// Synthetic numbers only. See docs/clinical/unitless-markers.md.
import { describe, expect, it } from 'vitest';
import { holdReason } from '../src/extraction/auto-accept-gate.ts';
import { extractValues } from '../src/extraction/extract.ts';
import { routeValue } from '../src/extraction/route.ts';
import { normaliseValue, parseUnit } from '../src/extraction/units.ts';
import { displayValue } from '../src/insights/display-unit.ts';
import { buildSeries, type ChartRow } from '../src/insights/series.ts';
import { entries } from './helpers/dictionary.ts';

const MARKERS = [
  { code: 'URINE_PH', stored: 'pH', units: [null, '', 'pH', 'PH', '-', '\u2013', '\u2014'] },
  { code: 'CHOL_HDL_RATIO', stored: 'ratio', units: [null, '', 'ratio', 'Ratio', ':1', ' : 1', '-', '\u2014'] },
  { code: 'AG_RATIO', stored: 'ratio', units: [null, '', 'ratio', 'RATIO', ':1', '-', '\u2013'] },
];

// STORY-123: the added ratios and indices, and the tests whose result is words (their stored word is "text result"). They have no unit either (that they wait: STORY-123.shared-and-held.test.ts).
const ADDED_123 = ['ANA', 'ANTI_HCV', 'APO_B_A1', 'AST_ALT_RATIO', 'BLOOD_GROUP', 'BUN_CREAT_RATIO', 'CHIK_IGM', 'DENGUE_IGG', 'DENGUE_IGM', 'DENGUE_NS1', 'FAI', 'GREEN_KING', 'HAV_IGM', 'HBSAG', 'HDL_LDL_RATIO',
  'HEV_IGM', 'HIV', 'HLA_B27', 'HOMA_IR', 'HPYLORI_IGG', 'INR', 'LDL_HDL_RATIO', 'MALARIA', 'MENTZER', 'NLR', 'RDWI', 'RH_TYPE', 'SMEAR_PLT', 'SMEAR_RBC', 'SMEAR_WBC', 'STOOL_BLOOD', 'TG_HDL_RATIO', 'TPHA',
  'UREA_CREAT_RATIO', 'URINE_APPEARANCE', 'URINE_BILE_SALTS', 'URINE_BLOOD', 'URINE_COLOUR', 'URINE_LE', 'URINE_NITRITE', 'URINE_OTHERS', 'URINE_SG', 'VDRL', 'WIDAL_PARA_AH', 'WIDAL_PARA_BH', 'WIDAL_TYPHI_H',
  'WIDAL_TYPHI_O'];

/** A stored row as the app writes it: the normalised value and unit come from `normaliseValue`. */
function row(code: string, id: string, date: string, value: string, unit: string | null): ChartRow {
  const n = normaliseValue({ markerCode: code, value, unit });
  return {
    id, profile_id: 'p', document_id: 'd', page_no: 1, marker_code: code, value_normalised: n.value_normalised, unit_normalised: n.unit_normalised,
    value_original: value, unit_original: unit, ref_low: 5, ref_high: 8, ref_range_text: '5.0 - 8.0', flag: null, taken_on: date, verification_status: 'confirmed', source_deleted: false,
  };
}

describe('STORY-026 ratios and pH are stored under one word and drawn', () => {
  it('STORY-026 the markers marked unitless in the dictionary are exactly these three and the ones STORY-123 added', () => {
    expect(entries.filter((e) => (e as unknown as { unitless?: boolean }).unitless).map((e) => e.code).sort()).toEqual([...MARKERS.map((m) => m.code), ...ADDED_123].sort());
  });

  it('STORY-026 every accepted unit of every marker has a stored unit to convert to', () => {
    const bad: string[] = [];
    for (const e of entries) for (const u of e.accepted_units) {
      const n = normaliseValue({ markerCode: e.code, value: '5', unit: u.unit });
      if (n.value_normalised === null || !n.unit_normalised) bad.push(`${e.code} "${u.unit}" ${n.reason}`);
    }
    expect(bad).toEqual([]);
  });

  it.each(MARKERS)('STORY-026 $code: every way of printing "no unit" gives the same number and the stored word "$stored"', ({ code, stored, units }) => {
    for (const unit of units) expect(normaliseValue({ markerCode: code, value: '6.0', unit }), JSON.stringify(unit)).toMatchObject({ value_normalised: 6, unit_normalised: stored, reason: 'ok' });
  });

  it.each(MARKERS)('STORY-026 $code: reports printing the unit differently land on one line, each with its printed range', ({ code, stored, units }) => {
    const rows = units.map((unit, i) => row(code, `r${i}`, `20${10 + i}-01-05`, '6.0', unit));
    const series = buildSeries(rows);
    expect(series).toHaveLength(1);
    expect(series[0]!.unit).toBe(stored);
    expect(series[0]!.points.map((p) => p.id)).toEqual(rows.map((r) => r.id));
    for (const p of series[0]!.points) expect(p, p.id).toMatchObject({ value: 6, unit: stored, band: { low: 5, high: 8 } });
  });

  it.each(MARKERS)('STORY-026 $code: nothing is shown as converted from another unit', ({ code, units }) => {
    for (const unit of units) expect(displayValue(row(code, 'r', '2020-01-05', '6.0', unit)), JSON.stringify(unit)).toMatchObject({ value: 6, text: '6.0', converted: false, review: false });
  });

  it('STORY-026 a unit that says something else is still not converted', () => {
    for (const unit of ['mg/dL', '%']) for (const { code } of MARKERS) expect(normaliseValue({ markerCode: code, value: '6', unit }).reason, `${code} ${unit}`).toBe('unit_not_listed');
    expect(parseUnit(':1', 'URINE_PH')).toBeNull();
    expect(parseUnit('-', 'TG')).toBeNull();
  });

  it('STORY-026 a marker with a real unit still needs it: no value and no band without one', () => {
    expect(normaliseValue({ markerCode: 'TG', value: '6', unit: null }).reason).toBe('unit_missing');
    const s = buildSeries([{ ...row('TG', 'r', '2020-01-05', '6', 'mg/dL'), unit_original: null }]);
    expect(s[0]!.points[0]!.band).toBeNull();
  });
});

describe('STORY-108 a ratio or pH waits for a person', () => {
  const open = { version: 'test', autoAccept: { digital: 0, 'embedded-ocr': 0, ocr: 0 } };
  // everything else in favour of auto-accept; `hold: null` is what the dictionary-flag gate (auto-accept-gate.ts) passes when it has no reason of its own
  const sure = { origin: 'parser', source: 'digital', confidence: 1, unit_recognised: true, plausible: true, hold: null } as const;

  it.each(MARKERS)('STORY-108 $code is never auto-accepted, whatever the threshold and confidence', ({ code }) => {
    expect(routeValue({ ...sure, marker_code: code }, open).verification_status).toBe('pending');
  });

  it('STORY-108 the hold names the reason: a urine pH is held as unitless, with or without "pH" printed; the ratios are held as well', () => {
    for (const unit_text of [null, 'pH', '-']) expect(holdReason({ marker_code: 'URINE_PH', unit_recognised: true, value_text: '6.0', label: 'pH', unit_text }), JSON.stringify(unit_text)).toBe('unitless');
    for (const { code } of MARKERS) expect(holdReason({ marker_code: code, unit_recognised: true, value_text: '6.0', label: 'x', unit_text: null }), code).not.toBeNull();
  });

  it('STORY-108 a marker with a unit is routed as before', () => {
    expect(routeValue({ ...sure, marker_code: 'TG' }, open).verification_status).toBe('auto_accepted');
  });

  it('STORY-108 a urine pH read with no unit is pending and already carries its stored value and word, so confirming it draws it', () => {
    const item = (text: string, x: number) => ({ text, x, y: 100, w: text.length * 5, h: 10 });
    // `images: []`: a born-digital page with no picture under its text (a page that cannot say is treated as a scan by the newer text-source rules, and would be pending for that)
    const page = { page: 1, width: 600, height: 800, items: [{ ...item('URINE EXAMINATION', 40), y: 60 }, item('pH', 40), item('6.0', 250), item('5.0 - 8.0', 420)], images: [] };
    const values = extractValues([page], { source: 'digital', thresholds: open });
    expect(values).toHaveLength(1);
    expect(values[0]).toMatchObject({ marker_code: 'URINE_PH', unit_original: null, value_normalised: 6, unit_normalised: 'pH', verification_status: 'pending' });
  });
});
