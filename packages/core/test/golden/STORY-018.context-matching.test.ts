// STORY-018 AC-5 (golden, S5-A2): on the fixtures that put blood and urine rows in one report, and on every row whose name needs a section ("Glucose", "Protein", "Albumin", "Sugar"), every value
// matches its expected marker code. Modules: extract.ts `extractValues(pages)`; the context rules of the dictionary. No wrong code is tolerated; missing rows count against the context recall target.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { dict, key } from '../helpers/dictionary.ts';
import { goldenRuns, targetOf, ws, type ExpectedValue, type Run } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages));
const bare = new Set((dict.context_rules ?? []).flatMap((r) => r.names.map(key)));
const found = (r: Run, e: ExpectedValue) => r.values.find((v) => v.page === e.page && ws(v.raw_name) === ws(e.raw_name) && ws(v.value_original) === ws(e.value_text));
const mixed = (r: Run) => r.fx.expected.values.some((e) => e.marker_code.startsWith('URINE_')) && r.fx.expected.values.some((e) => !e.marker_code.startsWith('URINE_'));

describe('STORY-018 AC-5 blood and urine on the golden run', () => {
  it('STORY-018 AC-5 the fixture set has reports with both urine and non-urine rows, and rows whose bare name needs a section (so the test cannot pass on nothing)', async () => {
    const rs = await runs();
    expect(rs.filter(mixed).length).toBeGreaterThanOrEqual(1);
    expect(rs.flatMap((r) => r.fx.expected.values.filter((e) => bare.has(key(e.raw_name)))).length).toBeGreaterThanOrEqual(3);
  });

  it('STORY-018 AC-5 every value of a mixed report matches its expected marker code: none wrong, and at least 90 percent found', async () => {
    const rs = (await runs()).filter(mixed);
    let n = 0; let ok = 0; const wrong: string[] = [];
    for (const r of rs) for (const e of r.fx.expected.values) {
      n++; const v = found(r, e);
      if (v?.marker_code === e.marker_code) ok++; else if (v && v.marker_code !== null) wrong.push(`${r.fx.id}: "${e.raw_name}" expected ${e.marker_code} got ${v.marker_code}`);
    }
    expect(wrong).toEqual([]);
    expect(ok / n, `${ok}/${n}`).toBeGreaterThanOrEqual(targetOf('contextRecall'));
  });

  it('STORY-018 AC-5 a bare name that needs a section ("Glucose", "Protein", ...) is never given the other section\'s marker, on any fixture', async () => {
    const wrong: string[] = [];
    for (const r of await runs()) for (const e of r.fx.expected.values.filter((x) => bare.has(key(x.raw_name)))) {
      const v = found(r, e);
      if (v && v.marker_code !== null && v.marker_code !== e.marker_code) wrong.push(`${r.fx.id}: "${e.raw_name}" under "${e.panel}" expected ${e.marker_code} got ${v.marker_code}`);
    }
    expect(wrong).toEqual([]);
  });

  it('STORY-018 AC-5 on the look-alike glucose fixture (fx11) the blood glucose rows are never the urine glucose and the reverse', async () => {
    const r = (await runs()).find((x) => x.fx.id.startsWith('fx11'))!;
    for (const e of r.fx.expected.values) { const v = found(r, e); if (v?.marker_code) expect(v.marker_code, `"${e.raw_name}" under "${e.panel}"`).toBe(e.marker_code); }
  });
});
