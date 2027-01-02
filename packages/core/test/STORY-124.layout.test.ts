// STORY-124: made-up reports in two layouts (test/helpers/checkup.ts), read as the apps read them. What is found, which test it gets, what is accepted, and that a page of another
// person, another sample, another day, old results or a control still waits. Synthetic persons, values and laboratory.
import { beforeAll, describe, expect, it } from 'vitest';
import type { ExtractedValue } from '../src/extraction/extract.ts';
import type { PositionedText } from '../src/extraction/parse.ts';
import { readLayouts } from '../src/extraction/values.ts';
import { checkup, LETTERHEAD, PACKAGE, packageReport, REPORT, rowsOf, sheetRows, type PackageOptions, type Sheet } from './helpers/checkup.ts';

const isSure = (v: ExtractedValue): boolean => v.verification_status === 'auto_accepted';
const values = async (pages: PositionedText[]): Promise<ExtractedValue[]> => (await readLayouts({ pages }))!.values;
const pack = async (sheets: readonly Sheet[] = PACKAGE, o: PackageOptions = {}) => values(packageReport(sheets, o));
const sureOn = (vs: ExtractedValue[], page: number): (string | null)[] => vs.filter((v) => v.page === page && isSure(v)).map((v) => v.marker_code);

describe.each([[4, 'four tests on a page'], [1, 'one test on a page']])('STORY-124 a report with a heading for each test, %s', (perPage) => {
  let got: ExtractedValue[] = [];
  beforeAll(async () => { got = await values(checkup(REPORT, { perPage }).map((p) => p.page)); });

  it('STORY-124 every printed row is found, with its value, unit and name', () => {
    expect(got).toHaveLength(rowsOf(REPORT).length);
    expect(got.map((v) => `${v.raw_name} ${v.value_original} ${v.unit_original ?? ''}`).sort()).toEqual(rowsOf(REPORT).map((r) => `${r[0]} ${r[1]} ${r[2]}`).sort());
  });
  it('STORY-124 no row gets the code of another test, and nearly every known name gets its own', () => {
    const want = new Map(rowsOf(REPORT).map((r) => [`${r[0]} ${r[1]}`, r[4]]));
    const wanted = got.filter((v) => want.get(`${v.raw_name} ${v.value_original}`) !== null);
    for (const v of wanted) expect([want.get(`${v.raw_name} ${v.value_original}`), null], v.raw_name).toContain(v.marker_code);
    expect(wanted.filter((v) => v.marker_code !== null).length).toBeGreaterThanOrEqual(wanted.length - 5);
  });
  it('STORY-124 at least 60 rows need no person; none of the urine page does', () => {
    expect(got.filter(isSure).length).toBeGreaterThanOrEqual(60);
    const urine = new Set(REPORT.at(-1)!.rows.map((r) => r[0]));
    expect(got.filter((v) => isSure(v) && urine.has(v.raw_name))).toEqual([]);
  });
});

describe('STORY-124 a package report with the patient and the sample on every page', () => {
  let got: ExtractedValue[] = [];
  beforeAll(async () => { got = await pack(); });

  it('STORY-124 every row is found, and none has the code of another test', () => {
    expect(got).toHaveLength(sheetRows(PACKAGE).length);
    sheetRows(PACKAGE).forEach((r, i) => { expect(got[i]!.value_original).toBe(r.value); if (r.code !== null) expect([r.code, null], r.name).toContain(got[i]!.marker_code); });
  });
  it('STORY-124 a name on two lines and a result in words are kept whole', () => {
    expect(got.find((v) => v.raw_name.startsWith('hsCRP'))!.raw_text).toContain('hsCRP (CRP, High Sensitivity)');
    expect(got.find((v) => v.raw_name.startsWith('HBsAg'))).toMatchObject({ value_original: 'Non Reactive', value: null, ref_range_text: 'Non-Reactive', verification_status: 'pending' });
  });
  it('STORY-124 most rows with a number need no person', () => {
    const numbers = got.filter((v) => v.value !== null);
    expect(numbers.filter(isSure).length / numbers.length).toBeGreaterThan(0.65);
  });
  it('STORY-124 every row with one clear printed range has its limits', () => {
    for (const v of got) if (/^[<>]?\s*\d[\d.]*(?:\s*-\s*\d[\d.]*)?$/.test(v.ref_range_text ?? '')) expect(v.ref_low !== null || v.ref_high !== null, `${v.raw_name} ${v.ref_range_text}`).toBe(true);
  });
  it('STORY-124 a value outside its range is accepted only because nothing in the file is marked; with one mark in the file it waits', async () => {
    const hba1c = (vs: ExtractedValue[]) => vs.find((v) => v.marker_code === 'HBA1C')!;
    expect(isSure(hba1c(got))).toBe(true);
    const marked = packageReport(PACKAGE);
    marked[4]!.items.push({ text: 'H', x: 325, y: marked[4]!.items.find((i) => i.text === 'Uric Acid')!.y, w: 5, h: 9 });
    expect(isSure(hba1c(await values(marked)))).toBe(false);
  });
});

describe('STORY-124 what still waits in the package report', () => {
  const KFT = 3, PAGE = KFT + 2; // the fourth sheet, behind the cover
  const all = ['CREAT', 'URIC_ACID', 'NA', 'CL', 'UREA'];
  const line = (at: number, text: string): Sheet[] => PACKAGE.map((s, i) => (i === KFT ? { ...s, body: [...s.body.slice(0, at), { text }, ...s.body.slice(at)] } : s));
  const grid = (change: (cells: string[][]) => string[][]) => (page: number, sample: string): string[][] => {
    const g = [['Patient Name', ': Alpha Synthetic', 'Lab No', ': EX100101'], ['Age/Gender', ': 38Y 3M 2D /Male', 'Collected On', ': 12/Jan/2026 08:10AM'], ['Referred By', ': Self', 'Reported On', ': 13/Jan/2026 09:30AM'], ['Sample Type', `: ${sample}`, 'Report Status', ': Final Report']];
    return page === KFT + 1 ? change(g) : g;
  };
  const swap = (from: string, to: string) => ({ grid: grid((g) => g.map((l) => l.map((t) => t.replace(from, to)))) });

  it('STORY-124 control: the page is accepted as printed', async () => { expect(sureOn(await pack(), PAGE)).toEqual(all); expect(sureOn(await pack(PACKAGE, swap('nothing', 'else')), PAGE)).toEqual(all); });

  it.each(['Mrs. Beta Synthetic', 'Beta Synthetic 33 Years / Female', 'Results of 12-01-2024', 'Visit 2'])('STORY-124 "%s" anywhere on a page holds the whole file', async (text) => {
    for (const at of [0, 3, 7]) expect((await pack(line(at, text))).filter(isSure), `line ${at}`).toEqual([]);
  });
  it.each([['another name', { name: (p: number) => (p === KFT + 1 ? 'Beta Synthetic' : 'Alpha Synthetic') }], ['another age', swap('38Y', '12Y')], ['the year before', { grid: grid((g) => g.map((l) => l.map((t) => t.replace('/2026', '/2025')))) }], ['a product of old results', { product: 'Previous Report' }], ['a product that is a woman\'s name', { product: 'Beta Synthetic Female' }]] as [string, PackageOptions][])(
    'STORY-124 with %s on one page nothing in the file is accepted', async (_what, o) => { expect((await pack(PACKAGE, o)).filter(isSure)).toEqual([]); });

  it.each(['Urine', '24 Hour Urine', 'Sample Type: Urine'])('STORY-124 another sample ("%s") named on the page holds all of it', async (text) => {
    for (const at of [0, 3, 7]) expect(sureOn(await pack(line(at, text)), PAGE), `line ${at}`).toEqual([]);
  });
  it.each(['Urine', 'Pleural Fluid', 'Asciaform'])('STORY-124 and so does a page whose own sample is "%s"', async (sample) => { expect(sureOn(await pack(PACKAGE, swap('Serum', sample)), PAGE)).toEqual([]); });
  it('STORY-124 and one that prints no sample', async () => { expect(sureOn(await pack(PACKAGE, { grid: grid((g) => g.slice(0, 3)) }), PAGE)).toEqual([]); });

  it.each(['Beta Synthetic', 'QC Level 1', 'Day 1', 'Repeat Analysis', 'Donor', 'Archived', 'The results below are of the mother of the patient and are given for comparison.'])('STORY-124 "%s" holds every row under it', async (text) => {
    expect(sureOn(await pack(line(0, text)), PAGE)).toEqual([]);
    expect(sureOn(await pack(line(3, text)), PAGE)).toEqual(all.slice(0, 2));
  });
  it.each(['Previous Result', 'Internal Quality Control'])('STORY-124 "%s" holds every row after it, to the end of the file', async (text) => {
    for (const at of [0, 3, 7]) { const got = await pack(line(at, text)); for (let p = PAGE + 1; p <= PACKAGE.length + 1; p++) expect(sureOn(got, p), `line ${at}, page ${p}`).toEqual([]); }
    expect(sureOn(await pack(line(0, text)), PAGE)).toEqual([]);
  });
  it('STORY-124 another test\'s name right over a row holds that row: it may be the other half of its name', async () => { expect(sureOn(await pack(line(3, 'HDL')), PAGE)).not.toContain('NA'); });
});

describe('STORY-124 a letterhead picture is no scan', () => {
  const sources = async (images: (i: number) => unknown[], sheets = PACKAGE) => { const pages = packageReport(sheets); pages.forEach((p, i) => { p.images = images(i) as never; }); return [...new Set((await readLayouts({ pages }))!.sources)]; };
  const { x, y, w, h } = LETTERHEAD;
  it('STORY-124 one picture, the same under the text of every page', async () => { expect(await sources(() => [LETTERHEAD])).toEqual(['text_layer']); });
  it('STORY-124 a page-sized picture of its own on each page is a scan', async () => {
    expect(await sources(() => [{ x, y, w, h }])).toEqual(['embedded_ocr']);
    expect(await sources((i) => [{ x, y, w, h, samePicture: `p${i}`, onPages: 1 }])).toEqual(['embedded_ocr']);
  });
  it('STORY-124 nor does a letterhead excuse a scan that lies on it', async () => { expect(await sources((i) => [LETTERHEAD, { x, y, w, h, samePicture: `p${i}`, onPages: 1 }])).toEqual(['embedded_ocr']); });
});
