// STORY-124: a row of digital text that proves itself (certain-row.ts) is accepted without a person: the whole listed name, the test's own unit and a value inside the two limits printed on its
// line. Rows, units, ranges and headings are exchanged here, to show what still waits. Synthetic values only.
import { describe, expect, it } from 'vitest';
import possible from '../src/extraction/possible-ranges.json' with { type: 'json' };
import { extractValues, type ExtractedValue } from '../src/extraction/extract.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { entries } from './helpers/dictionary.ts';
import { cells, pageOf } from './helpers/page.ts';
import { packageReport, type PackageOptions, type Sheet, type SheetRow } from './helpers/checkup.ts';

type Row = [name: string, value: string, unit: string | undefined, range: string | undefined, flag?: string];
type Kind = 'digital' | 'embedded-ocr' | 'ocr';
const read = (row: Row, source: Kind = 'digital'): ExtractedValue | undefined => extractValues([{ ...pageOf([cells(...row)]), images: [], invisibleText: false }], { source })[0];
const accepted = (row: Row, source?: Kind): boolean => read(row, source)?.verification_status === 'auto_accepted';

describe('STORY-124 a test with no sourced possible range', () => {
  const ranges = possible.ranges as unknown as Record<string, unknown>;
  const ROWS: Row[] = [['Homocysteine', '9.8', 'umol/L', '5.0 - 13.9'], ['RDW (SD)', '42', 'fL', '37 - 54'], ['Lactate Dehydrogenase', '171', 'U/L', '120 - 246']];

  it.each(ROWS)('STORY-124 %s %s %s [%s]: inside both printed limits it is accepted', (...row) => {
    const v = read(row)!;
    expect(v.marker_code).not.toBeNull();
    expect(v.marker_code! in ranges).toBe(false);
    expect(v).toMatchObject({ verification_status: 'auto_accepted', hold: null });
  });

  it.each(ROWS)('STORY-124 %s: the same row waits when anything on it does not agree', (name, value, unit, range) => {
    const [low, high] = range!.split(' - ');
    const waits: Record<string, Row> = {
      'above its range': [name, String(Number(high) + 1), unit, range], 'below its range': [name, String(Number(low) / 2), unit, range],
      'one limit only': [name, value, unit, `< ${high}`], 'no range': [name, value, unit, undefined], 'limits the wrong way round': [name, value, unit, `${high} - ${low}`],
      'no unit': [name, value, undefined, range], 'a unit of another test': [name, value, 'mmol/mol', range], 'a mark beside it': [name, value, unit, range, 'H'], 'a star beside it': [name, value, unit, range, '*'],
      'a sign before it': [name, `<${value}`, unit, range],
    };
    for (const [why, row] of Object.entries(waits)) expect(accepted(row), why).toBe(false);
  });

  it.each(['embedded-ocr', 'ocr'] as const)('STORY-124 never in text read by OCR (%s)', (source) => {
    for (const row of ROWS) expect(accepted(row, source), row[0]).toBe(false);
  });

  it('STORY-124 never under a listed misspelling', () => {
    const plain = (n: string) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
    const bad: string[] = [];
    for (const e of entries.filter((x) => x.value_type === 'numeric' && !(x.code in ranges))) for (const name of e.misspellings) {
      if (![...e.synonyms, ...e.abbreviations, e.name].some((n) => plain(n) === plain(name)) && accepted([name, '5', e.accepted_units[0]!.unit || undefined, '1 - 9'])) bad.push(`${e.code} ${name}`);
    }
    expect(bad).toEqual([]);
  });
});

describe('STORY-124 look-alike names', () => {
  it.each<Row>([['Mean Corpuscular Hemoglobin', '29', 'pg', '27 - 32'], ['MCHC', '33', 'g/dL', '32 - 36'], ['BUN', '12', 'mg/dL', '7 - 20'], ['Gamma Glutamyl Transpeptidase', '19', 'U/L', '5 - 40']])('STORY-124 %s %s %s [%s] is accepted', (...row) => {
    expect(read(row)).toMatchObject({ verification_status: 'auto_accepted', hold: null });
  });
  it('STORY-124 two look-alikes with exchanged names or units both wait', () => {
    for (const row of [['MCHC', '29', 'pg', '27 - 32'], ['MCH', '33', 'g/dL', '32 - 36']] as Row[]) expect(accepted(row), row.join(' ')).toBe(false);
  });
  it.each(['17 - 43', '15 - 40', '< 40'])('STORY-124 urea nitrogen with a range of urea (%s) waits: the laboratory may have meant urea', (range) => {
    for (const name of ['BUN', 'Blood Urea Nitrogen']) expect(accepted([name, '30', 'mg/dL', range]), name).toBe(false);
  });
  it('STORY-124 random glucose and a vitamin D label stay held: what they are is not in their name', () => {
    expect(accepted(['Random Blood Sugar', '110', 'mg/dL', '70 - 140'])).toBe(false);
    expect(accepted(['Vitamin D', '33', 'ng/mL', '30 - 100'])).toBe(false);
  });
});

// ---------- the whole path of the apps, on the package layout
const row = (name: string, value: string, unit: string, range: string | string[], code: string | null): SheetRow => ({ name, value, ...(unit ? { unit } : {}), range: Array.isArray(range) ? range : [range], code });
const CBC: SheetRow[] = [row('Hemoglobin', '14.1', 'g/dL', '13.5 - 17.5', 'HGB'), row('MCH', '29', 'pg', '27 - 32', 'MCH'), row('MCHC', '33.1', 'g/dL', '32 - 36', 'MCHC'), row('RDW (SD)', '42', 'fL', '37 - 54', 'RDW_SD'), row('Platelet Count', '241', '10^3/uL', '150 - 410', 'PLT')];
const LFT: SheetRow[] = [row('Total Protein', '7.2', 'g/dL', '6.0 - 8.0', 'PROTEIN_TOTAL'), row('Albumin, Serum', '4.3', 'g/dL', '3.4 - 5.0', 'ALBUMIN'), row('A/G Ratio', '1.5', 'Ratio', '1.1 - 2.2', 'AG_RATIO'), row('Gamma Glutamyl Transpeptidase', '19', 'U/L', '5 - 40', 'GGT')];
const sheets = (cbc: SheetRow[] = CBC, lft: SheetRow[] = LFT, heads = ['Hemogram', 'Liver Profile']): Sheet[] => [{ sample: 'EDTA Blood', body: [heads[0]!, ...cbc] }, { sample: 'Serum', body: [heads[1]!, ...lft] }];
const go = async (s: Sheet[], o: PackageOptions = {}) => (await readLayouts({ pages: packageReport(s, o) }))!.values;
const sure = async (s: Sheet[], o: PackageOptions = {}) => (await go(s, o)).filter((v) => v.verification_status === 'auto_accepted');
const turned = <T>(list: readonly T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]!);

describe('STORY-124 rows, units, ranges and headings exchanged on a page', () => {
  it('STORY-124 as printed, every row is accepted under its own test', async () => {
    expect((await sure(sheets())).map((v) => [v.marker_code, v.value_original])).toEqual([...CBC, ...LFT].map((r) => [r.code, r.value]));
  });

  it('STORY-124 in any order of the rows each value keeps its own name, unit and range', async () => {
    const want = new Map([...CBC, ...LFT].map((r) => [r.code, `${r.name} ${r.value} ${r.unit} ${r.range![0]}`]));
    for (let by = 1; by < 5; by++) for (const order of [turned(CBC, by), [...turned(CBC, by)].reverse()]) {
      const got = await sure(sheets(order, turned(LFT, by)));
      expect(got).toHaveLength(9);
      for (const v of got) expect(`${v.raw_name} ${v.value_original} ${v.unit_original} ${v.ref_range_text}`).toBe(want.get(v.marker_code));
    }
  });

  it('STORY-124 with the units, ranges, values or names of other rows, no row is accepted whose parts do not agree', async () => {
    let held = 0;
    for (const [list, place] of [[CBC, 0], [LFT, 1]] as const) for (let by = 1; by < list.length; by++) for (const part of ['unit', 'range', 'value', 'name'] as const) {
      const mixed = list.map((r, i) => ({ ...r, [part]: list[(i + by) % list.length]![part] }) as SheetRow);
      const got = await sure(place === 0 ? sheets(mixed) : sheets(CBC, mixed));
      held += 9 - got.length;
      for (const v of got) {
        const e = entries.find((x) => x.code === v.marker_code)!;
        expect(e.accepted_units.some((u) => u.unit.toLowerCase() === (v.unit_original ?? '').toLowerCase()), `${part} ${by}: ${v.raw_name} ${v.unit_original}`).toBe(true);
        expect(mixed.concat(place === 0 ? LFT : CBC).some((r) => r.name === v.raw_name && r.value === v.value_original && r.range![0] === v.ref_range_text), `${part} ${by}: ${v.raw_name}`).toBe(true);
      }
    }
    expect(held).toBeGreaterThan(70);
  });

  it('STORY-124 the headings of the two pages exchanged: no value gets another test', async () => {
    const all = await go(sheets(CBC, LFT, ['Liver Profile', 'Hemogram']));
    expect(all).toHaveLength(9);
    for (const v of all) expect([[...CBC, ...LFT].find((r) => r.value === v.value_original)!.code, null]).toContain(v.marker_code);
  });

  it('STORY-124 a ratio needs its page: with no sample above its table, or with no page of its own, it waits', async () => {
    const ratio = (vs: ExtractedValue[]) => vs.some((v) => v.marker_code === 'AG_RATIO');
    expect(ratio(await sure(sheets()))).toBe(true);
    expect(ratio(await sure(sheets(), { grid: (_p, s) => [['Patient Name', ': Alpha Synthetic', 'Collected On', ': 12/Jan/2026 08:10AM'], ...(s === 'Serum' ? [] : [['Sample Type', `: ${s}`]])] }))).toBe(false);
    expect(accepted(['A/G Ratio', '1.5', 'Ratio', '1.1 - 2.2'])).toBe(false);
  });
});

describe('STORY-124 the limits of a row, for its status and its bar', () => {
  const BANDS = ['Desirable : <200', 'Borderline: 200-239', 'High : >/=240'];
  const HDL = row('HDL Cholesterol', '47', 'mg/dl', '40 - 60', 'HDL_C');
  const lipid = async (...rows: SheetRow[]) => (await go([{ sample: 'Serum', body: ['Lipid Profile', ...rows] }, ...sheets()])).filter((v) => v.page === 2);

  it('STORY-124 one clear range between two lists of tiers keeps its limits', async () => {
    const [chol, hdl, tg] = await lipid(row('Total Cholesterol', '171', 'mg/dl', BANDS, 'CHOL_TOTAL'), HDL, row('Triglycerides', '118', 'mg/dl', ['Desirable : <150', 'High : >=200'], 'TG'));
    expect(hdl).toMatchObject({ marker_code: 'HDL_C', ref_low: 40, ref_high: 60, ref_range_text: '40 - 60', verification_status: 'auto_accepted' });
    for (const v of [chol, tg]) expect(v).toMatchObject({ ref_low: null, ref_high: null });
  });
  it('STORY-124 it also does under a list whose tiers start on lines with nothing beside them', async () => {
    const list: SheetRow = { ...row('Total Cholesterol', '171', 'mg/dl', [...BANDS, 'Very high : > 300', 'Severe : > 400'], 'CHOL_TOTAL') };
    expect((await lipid(list, HDL))[1]).toMatchObject({ marker_code: 'HDL_C', ref_low: 40, ref_high: 60 });
  });
  it.each([['a tier below', ['40 - 60', 'High : > 60']], ['a second range below', ['40 - 60', '50 - 70']], ['a sex below', ['40 - 60', 'Female : 50 - 70']]])('STORY-124 with %s no limit is read', async (_what, range) => {
    const v = (await lipid({ ...HDL, range }))[0]!;
    expect(v).toMatchObject({ ref_low: null, ref_high: null, flag: null });
    expect(v.ref_range_text).toMatch(/\u2026$/);
  });
  it('STORY-124 a value under a list of tiers is accepted with its words cut and no limit, so nothing says High or Low', async () => {
    for (const value of ['171', '251']) expect((await lipid(row('Total Cholesterol', value, 'mg/dl', BANDS, null), HDL))[0]).toMatchObject({ marker_code: 'CHOL_TOTAL', value_original: value, verification_status: 'auto_accepted', hold: null, ref_low: null, ref_high: null, flag: null, ref_range_text: 'Desirable : <200\u2026' });
  });
  it.each<[string, SheetRow]>([['another unit', row('Total Cholesterol', '171', 'U/L', BANDS, null)], ['a value the test cannot have', row('Total Cholesterol', '171000', 'mg/dl', BANDS, null)], ['a misspelt name', row('Cholestrol', '171', 'mg/dl', BANDS, null)], ['no sourced range', row('Cholesterol Non-HDL', '124', 'mg/dl', ['Desirable : <130', 'High : >160'], null)]])('STORY-124 such a value waits with %s', async (_what, r) => {
    expect((await lipid(r, HDL))[0]).toMatchObject({ verification_status: 'pending' });
  });

  const one = async (r: SheetRow) => (await lipid(r))[0]!;
  it('STORY-124 on the patient\'s own page the unit column speaks of the value and of its range', async () => {
    expect(await one(row('Vit B12', '412', 'pg/ml', '211 - 946', 'VITB12'))).toMatchObject({ ref_low: 211, ref_high: 946, verification_status: 'auto_accepted' });
    expect(await one(row('Total T3', '1.1', 'ng/ml', '0.8 - 2.0', 'T3_TOTAL'))).toMatchObject({ ref_low: 0.8, ref_high: 2, verification_status: 'pending', hold: 'unverified_entry' });
    expect(await one(row('Bilirubin - Direct', '0.1', 'mg/dl', '0 - 0.2', 'BILI_DIRECT'))).toMatchObject({ ref_low: 0, ref_high: 0.2, verification_status: 'auto_accepted' });
  });
  it.each([['250000', '/cumm', '1.5 - 4.1', 'Platelet Count'], ['250', '/cumm', '150 - 410', 'Platelet Count'], ['2.5', 'lakhs/cumm', '150000 - 410000', 'Platelet Count'], ['7500', '/cumm', '4.0 - 11.0', 'Total WBC Count'], ['42', '%', '0.36 - 0.46', 'Hematocrit']])('STORY-124 a range in another scale gives no limit there either: %s %s [%s] %s', async (value, unit, range, name) => {
    expect(await one(row(name, value, unit, range, null))).toMatchObject({ ref_low: null, ref_high: null, verification_status: 'pending' });
  });
  it('STORY-124 nor does a range that prints its own, other unit', async () => {
    const v = await one(row('Vit B12', '412', 'pg/ml', '156 - 672 pmol/L', 'VITB12'));
    expect([v.ref_low, v.ref_high, v.verification_status]).toEqual([null, null, 'pending']);
  });
});

describe('STORY-124 urine, on a page that says urine', () => {
  const URINE: SheetRow[] = [row('Sp. Gravity', '1.018', '', '1.003 - 1.035', 'URINE_SG'), row('pH', '6.0', '', '5.0 - 8.0', 'URINE_PH'), row('Nitrites', 'Absent', '', 'Absent', 'URINE_NITRITE')];
  const urine = (sample: string, body: Sheet['body'] = ['Complete Urine Examination', 'CHEMICAL EXAMINATION', ...URINE]): Sheet[] => [...sheets(), { sample, department: 'CLINICAL PATHOLOGY', body }];
  const codes = async (s: Sheet[]) => (await sure(s)).filter((v) => v.page === 4).map((v) => v.marker_code);

  it('STORY-124 a number inside its two limits is accepted; a result in words waits', async () => { expect(await codes(urine('Urine'))).toEqual(['URINE_SG', 'URINE_PH']); });
  it.each(['24 Hour Urine', 'Urine & Serum', 'Pleural Fluid', 'Serum', 'Stool'])('STORY-124 with the sample "%s" nothing of it is accepted', async (sample) => { expect(await codes(urine(sample))).toEqual([]); });
  it('STORY-124 a blood test on a page that says urine is never accepted', async () => {
    const blood = [row('Sodium', '140', 'mmol/L', '136 - 145', 'NA'), row('S. Creatinine', '0.9', 'mg/dL', '0.6 - 1.2', 'CREAT'), row('Fasting Blood Sugar', '90', 'mg/dL', '70 - 100', 'GLU_FASTING'), row('Calcium', '9.4', 'mg/dL', '8.6 - 10.2', 'CA')];
    for (const heading of ['Urine Routine Examination', 'Kidney Function Test']) expect(await codes(urine('Urine', [heading, ...blood])), heading).toEqual([]);
  });
  it('STORY-124 old results, a control or another sample named on the page hold them', async () => {
    for (const text of ['Previous Result', 'Internal Quality Control', 'Sample Type: Serum']) expect(await codes(urine('Urine', ['Urine Routine Examination', { text }, ...URINE])), text).toEqual([]);
  });
});
