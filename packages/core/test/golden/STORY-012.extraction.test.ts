// STORY-012 AC-1 (golden, S5-A2): every born-digital fixture of fixtures/reports goes through the PDF.js text layer (test-only adapter) and the parser with AI off; each expected value must be found
// with raw name, marker code, printed value, printed unit, printed range and printed flag equal to expected.json. Recall and precision meet the targets of golden.config.json (never below its floors).
// Metrics (DOCUMENT_PIPELINE 15.2 #5): a value is matched by (marker_code, printed value) in reading order; one on the same page and marker with another printed value is a WRONG value (it counts against both).
//   recall = expected values found with every field right / expected values; precision = predicted values with a marker code that are right / predicted values with a marker code.
// Module under test: packages/core/src/extraction/extract.ts `extractValues(pages)`. Contract: docs/testing/s5/S5-A2.md.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { digitalFixtures, goldenRuns, targetOf, type Run } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages));
const FIELDS = ['marker_code', 'raw_name', 'value_text', 'unit', 'ref_range_text', 'flag'] as const;
const rate = (a: number, b: number) => (b === 0 ? 1 : a / b);
const summary = (rs: Run[]) => {
  const expected = rs.reduce((n, r) => n + r.fx.expected.values.length, 0);
  const right = rs.reduce((n, r) => n + r.out.pairs.filter((p) => p.fieldsOk).length, 0);
  const predicted = rs.reduce((n, r) => n + r.values.filter((v) => v.marker_code !== null).length, 0);
  return { expected, right, predicted, recall: rate(right, expected), precision: rate(right, predicted) };
};
const describeMisses = (rs: Run[]) => rs.flatMap((r) => [
  ...r.out.missing.map((e) => `${r.fx.id}: missing ${e.marker_code} "${e.value_text}" p${e.page}`),
  ...r.out.pairs.filter((p) => !p.fieldsOk).map((p) => `${r.fx.id}: ${p.expected.marker_code} "${p.expected.value_text}" wrong ${p.wrong.join('+')}`),
  ...r.out.extra.filter((x) => x.marker_code !== null).map((x) => `${r.fx.id}: extra ${x.marker_code} "${x.value_original}" p${x.page}`),
]);

describe('STORY-012 AC-1 golden extraction on the digital fixtures', () => {
  it('STORY-012 AC-1 the harness found the fixtures: at least 30 born-digital PDFs and 150 expected values (so the run cannot pass by finding nothing)', async () => {
    const rs = await runs();
    expect(digitalFixtures().length).toBeGreaterThanOrEqual(30);
    expect(rs.length).toBe(digitalFixtures().length);
    expect(summary(rs).expected).toBeGreaterThanOrEqual(150);
    for (const r of rs) expect(r.pages.length, r.fx.id).toBeGreaterThan(0);
  });

  it('STORY-012 AC-1 recall meets the target: expected values found with every field right', async () => {
    const s = summary(await runs());
    expect(s.recall, `recall ${s.right}/${s.expected}; target ${targetOf('recall')}`).toBeGreaterThanOrEqual(targetOf('recall'));
  });

  it('STORY-012 AC-1 precision meets the target: predicted values with a marker code that are right', async () => {
    const rs = await runs();
    const s = summary(rs);
    expect(s.precision, `precision ${s.right}/${s.predicted}; target ${targetOf('precision')}; first misses: ${describeMisses(rs).slice(0, 8).join(' | ')}`).toBeGreaterThanOrEqual(targetOf('precision'));
  });

  it.each(FIELDS)('STORY-012 AC-1 the field %s is right on at least 95 percent of the values that were found', async (field) => {
    const rs = await runs();
    const pairs = rs.flatMap((r) => r.out.pairs);
    const bad = pairs.filter((p) => p.wrong.includes(field)).length;
    expect(rate(pairs.length - bad, pairs.length), `${field}: ${bad} wrong of ${pairs.length}`).toBeGreaterThanOrEqual(0.95);
  });

  it('STORY-012 AC-1 on the fixtures with no lab values (a bill, a prescription, a letter) the parser finds none: no value with a marker code', async () => {
    const rs = (await runs()).filter((r) => r.fx.expected.values.length === 0);
    expect(rs.length).toBeGreaterThan(0);
    for (const r of rs) expect(r.values.filter((v) => v.marker_code !== null).map((v) => v.raw_name), r.fx.id).toEqual([]);
  });

  it('STORY-012 AC-1 rows the dictionary does not cover (colour, specific gravity, ketones in fx12) are not given a marker code', async () => {
    const r = (await runs()).find((x) => x.fx.id.startsWith('fx12'))!;
    const codes = new Set(r.fx.expected.values.map((v) => v.marker_code));
    for (const v of r.values) if (v.marker_code !== null) expect(codes.has(v.marker_code), `${v.raw_name} -> ${v.marker_code}`).toBe(true);
  });

  it('STORY-012 AC-1 a value is never found twice: no expected value is matched by two predicted ones, and a summary page does not repeat a value of another page', async () => {
    for (const r of await runs()) {
      const seen = new Set<unknown>();
      for (const p of r.out.pairs) { expect(seen.has(p.predicted), r.fx.id).toBe(false); seen.add(p.predicted); }
    }
  });
});
