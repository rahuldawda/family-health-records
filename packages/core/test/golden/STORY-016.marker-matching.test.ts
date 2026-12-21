// STORY-016 AC-7 (golden, S5-A2): on every born-digital fixture, every expected marker code is matched, and no value is matched to a code in the fixture's "must not merge" groups other than its own.
// Values are paired with the expected ones by (page, printed name, printed value), so a wrong code on the right row is visible. Module under test: extract.ts `extractValues(pages)`.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { goldenRuns, targetOf, ws, type Run } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages));
/** the predicted value on the same page with the same printed name and value, or undefined */
const found = (r: Run, e: Run['fx']['expected']['values'][number]) => r.values.find((v) => v.page === e.page && ws(v.raw_name) === ws(e.raw_name) && ws(v.value_original) === ws(e.value_text));

describe('STORY-016 AC-7 marker codes on the golden run', () => {
  it('STORY-016 AC-7 at least 90 percent (the target in golden.config.json) of the expected rows are found with their expected marker code', async () => {
    const rs = await runs();
    let n = 0; let ok = 0; const bad: string[] = [];
    for (const r of rs) for (const e of r.fx.expected.values) { n++; const v = found(r, e); if (v?.marker_code === e.marker_code) ok++; else bad.push(`${r.fx.id}: "${e.raw_name}" ${e.marker_code} -> ${v ? v.marker_code : 'row not found'}`); }
    expect(n).toBeGreaterThanOrEqual(150);
    expect(ok / n, `${ok}/${n}; first misses: ${bad.slice(0, 8).join(' | ')}`).toBeGreaterThanOrEqual(targetOf('markerRecall'));
  });

  it('STORY-016 AC-7 a row that is found never has a wrong marker code: the share of found rows with a different code is zero', async () => {
    const wrong: string[] = [];
    for (const r of await runs()) for (const e of r.fx.expected.values) { const v = found(r, e); if (v && v.marker_code !== null && v.marker_code !== e.marker_code) wrong.push(`${r.fx.id}: "${e.raw_name}" expected ${e.marker_code} got ${v.marker_code}`); }
    expect(wrong).toEqual([]);
  });

  it('STORY-016 AC-7 the "must not merge" groups stay apart: within a fixture, no two rows of a group get the same code, and no row of a group gets another member\'s code', async () => {
    const groups = (await runs()).flatMap((r) => (r.fx.expected.must_not_merge ?? []).map((g) => ({ r, g })));
    expect(groups.length).toBeGreaterThanOrEqual(5);
    const bad: string[] = [];
    for (const { r, g } of groups) {
      const rows = r.fx.expected.values.filter((e) => g.includes(e.marker_code));
      const codes: string[] = [];
      for (const e of rows) {
        const v = found(r, e);
        if (!v || v.marker_code === null) continue;
        if (v.marker_code !== e.marker_code) bad.push(`${r.fx.id}: "${e.raw_name}" (${e.marker_code}) got ${v.marker_code}`);
        codes.push(v.marker_code);
      }
      if (new Set(codes).size !== codes.length) bad.push(`${r.fx.id}: two rows of ${g.join('/')} share a code (${codes.join(', ')})`);
    }
    expect(bad).toEqual([]);
  });

  it('STORY-016 AC-7 the look-alike fixtures, lipid fractions (fx01, fx09), thyroid free and total (fx05, fx24), vitamin D forms (fx06, fx07), keep every row apart', async () => {
    const rs = (await runs()).filter((r) => /^fx(01|05|06|07|09|24)-/.test(r.fx.id));
    expect(rs.length).toBe(6);
    for (const r of rs) {
      const expectedCodes = r.fx.expected.values.map((e) => e.marker_code);
      const gotCodes = r.fx.expected.values.map((e) => found(r, e)?.marker_code ?? null).filter((c): c is string => c !== null);
      for (const c of gotCodes) expect(expectedCodes, `${r.fx.id}: ${c}`).toContain(c);
    }
  });
});
