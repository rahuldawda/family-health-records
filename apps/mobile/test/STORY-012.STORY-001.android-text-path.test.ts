// STORY-012 (extraction) and STORY-001 (upload), S5-A7: the Android text path (PDFium characters -> groupPdfiumChars -> the parser of S5-A2) must give the values the web gets from PDF.js on every digital report fixture, field by
// field (marker, printed value, unit, range, flag), and the page-removal plan the web gets. A value that cannot be read must be missing (and so go to review), never a wrong one. The characters are those of the synthetic fixtures as
// PDFium reported them (the same engine as the phone, built for the web assembly; boxes rounded to 0.01 pt; page size rounded to whole points as the service reports it) in data/pdfium-chars-reports.json.gz. Nothing of a real document.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, extractValues, parseRemovalThresholds, planRemoval } from '@fhr/core';
import { groupPdfiumChars } from '../modules/fhr-pdf/index.ts';
import { digitalFixtures, matchValues, textLayer } from '../../../packages/core/test/golden/harness.ts';
import { pagesOf } from '../../../packages/core/test/golden/removal-harness.ts';

type Dump = Record<string, { page: number; width: number; height: number; chars: [string, number, number, number, number][] }[]>;
const readDump = (name: string) => JSON.parse(gunzipSync(readFileSync(join(import.meta.dirname, 'data', name))).toString('utf8')) as Dump;
const dump: Dump = { ...readDump('pdfium-chars-reports.json.gz'), ...readDump('pdfium-chars-fx37-fx38.json.gz') }; // S5-A8: fx37 and fx38 are in their own file
const E2E = parseRemovalThresholds({ removal: { blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 2, maxRemovedFraction: 0.75, removalRateTarget: 0 } });
const androidPages = (id: string) => dump[id]!.map((p) => { const height = Math.round(p.height); return { page: p.page, width: Math.round(p.width), height, items: groupPdfiumChars(p.chars.map(([c, left, right, bottom, top]) => ({ c, left, right, bottom, top })), height) }; });

describe('STORY-012 STORY-001 the Android text path reads what the web reads', () => {
  const fixtures = digitalFixtures().filter((f) => dump[f.id] !== undefined);
  it('STORY-012 the dump has every digital fixture that has a text layer (all but the scans)', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(29);
    expect(Object.keys(dump).length).toBe(fixtures.length);
  });

  it('STORY-012 every expected value of every fixture is read from the PDFium characters exactly as expected.json has it (marker, printed value, name, unit, range, flag): none missing, none wrong', () => {
    const bad: string[] = []; let right = 0; let expected = 0;
    for (const fx of fixtures) {
      const out = matchValues(fx.expected.values, extractValues(androidPages(fx.id)));
      expected += fx.expected.values.length; right += out.pairs.filter((p) => p.fieldsOk).length;
      for (const m of out.missing) bad.push(`${fx.id}: missing ${m.marker_code}`);
      for (const p of out.pairs.filter((q) => !q.fieldsOk)) bad.push(`${fx.id}: ${p.expected.marker_code} wrong ${p.wrong.join(',')}`);
    }
    expect(bad).toEqual([]);
    expect(right).toBe(expected);
    expect(expected).toBeGreaterThanOrEqual(150);
  });

  it('STORY-012 the Android path reads no value the web does not read: the extra values per fixture are the web\'s own', async () => {
    const bad: string[] = [];
    for (const fx of fixtures) {
      const web = matchValues(fx.expected.values, extractValues(await textLayer(fx))).extra.map((e) => `${e.marker_code}|${e.value_original}`).sort();
      const android = matchValues(fx.expected.values, extractValues(androidPages(fx.id))).extra.map((e) => `${e.marker_code}|${e.value_original}`).sort();
      if (JSON.stringify(web) !== JSON.stringify(android)) bad.push(`${fx.id}: android ${android.length} extra, web ${web.length}`);
    }
    expect(bad).toEqual([]);
  }, 60_000);

  it('STORY-012 STORY-123 a count of cells printed as "1-2" (urine epithelial cells, fx12) is a known test on both paths, with no number: not chartable, and it goes to review', async () => {
    const fx = fixtures.find((f) => f.id.startsWith('fx12'))!;
    for (const values of [extractValues(androidPages(fx.id)), extractValues(await textLayer(fx))]) {
      const rows = values.filter((v) => /epithelial/i.test(v.raw_name));
      expect(rows.length).toBe(1);
      expect(rows[0]).toMatchObject({ marker_code: 'URINE_EPITHELIAL', loinc: '5787-7', value: null, value_normalised: null, chart_eligible: false, review: true });
    }
  });

  it('STORY-001 the page-removal plan from the Android text equals the web plan on every fixture, and no page that holds values is removed', async () => {
    const bad: string[] = [];
    for (const fx of fixtures) {
      const web = await pagesOf(new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/reports', fx.id, 'report.pdf'))));
      const planOf = (items: (i: number) => { text: string; x: number; y: number; w: number; h: number }[]) => planRemoval(classifyPages(web.map((w, i) => evidenceOf({ text: { page: i + 1, width: w.text.width, height: w.text.height, items: items(i) }, graphicsAreaFraction: w.graphicsAreaFraction, inkCoverage: null, textState: 'ok' })), E2E), E2E);
      const a = planOf((i) => androidPages(fx.id)[i]!.items); const w = planOf((i) => web[i]!.text.items);
      if (JSON.stringify(a) !== JSON.stringify(w)) bad.push(`${fx.id}: android ${JSON.stringify(a.remove)} web ${JSON.stringify(w.remove)}`);
      const keep = new Set(fx.expected.pages.filter((p) => p.must_keep).map((p) => p.page));
      for (const p of a.remove) if (keep.has(p)) bad.push(`${fx.id}: removed page ${p} that must be kept`);
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
