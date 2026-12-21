// STORY-017 AC-7 (golden, S5-A2): on the fixtures with SI units, the normalised value equals the expected one. expected.json holds no normalised value, so the expectation is computed here from the
// printed value and unit with the dictionary's own factor or formula (an independent computation of the same rule). Module under test: extract.ts `extractValues(pages)`.
import { describe, expect, it } from 'vitest';
import { extractValues } from '../../src/extraction/extract.ts';
import { entries, type Entry } from '../helpers/dictionary.ts';
import { goldenRuns, targetOf, ws, type ExpectedValue, type Run } from './harness.ts';

const runs = () => goldenRuns((pages) => extractValues(pages));
const fold = (u: string) => u.normalize('NFKC').toLowerCase().replace(/[µμ]/g, 'u').replace(/\s+/g, '');
const SI = /mmol|umol|nmol|pmol|mol\/|\/L$/i;
function expectedNormalised(e: ExpectedValue): { value: number; unit: string } | null {
  const entry: Entry | undefined = entries.find((x) => x.code === e.marker_code);
  if (!entry || e.value === null) return null;
  const row = entry.accepted_units.find((u) => fold(u.unit) === fold(e.unit));
  if (!row) return null;
  const canon = entry.accepted_units.find((u) => /^canonical/.test(u.derivation) && u.factor_to_canonical === 1);
  if (!canon) return null;
  if (row.factor_to_canonical !== null) return { value: e.value * row.factor_to_canonical, unit: canon.unit };
  const m = /=\s*([0-9.]+)\s*x\s*[^+]+\+\s*([0-9.]+)/.exec(row.formula ?? '');
  return m ? { value: Number(m[1]) * e.value + Number(m[2]), unit: canon.unit } : null;
}
const QUALIFIED = /^\s*(<=|>=|<|>|\u2264|\u2265)/; // a bound, not a measurement: it never has a normalised value (S5-A1 contract, clinical review B3)
const found = (r: Run, e: ExpectedValue) => r.values.find((v) => v.page === e.page && ws(v.raw_name) === ws(e.raw_name) && ws(v.value_original) === ws(e.value_text));

describe('STORY-017 AC-7 normalised values on the golden run', () => {
  it('STORY-017 AC-7 the fixtures include SI-unit values (mmol/L, umol/L, pmol/L, nmol/L, mmol/mol), at least 10', async () => {
    const si = (await runs()).flatMap((r) => r.fx.expected.values.filter((e) => SI.test(e.unit)));
    expect(si.length).toBeGreaterThanOrEqual(10);
  });

  it('STORY-017 AC-7 every value that was found normalises to the expected number and the dictionary\'s canonical unit, in every unit, not only SI ones', async () => {
    const bad: string[] = []; let n = 0; let qualified = 0;
    for (const r of await runs()) for (const e of r.fx.expected.values) {
      if (QUALIFIED.test(e.value_text)) {
        const q = found(r, e);
        if (q) { qualified++; if (q.value_normalised !== null) bad.push(`${r.fx.id}: bound ${e.marker_code} ${e.value_text} ${e.unit} was normalised to ${q.value_normalised}, want null`); }
        continue;
      }
      const want = expectedNormalised(e); const v = found(r, e);
      if (!want || !v) continue;
      n++;
      if (v.value_normalised === null || Math.abs(v.value_normalised - want.value) > 1e-9 * Math.max(1, Math.abs(want.value)) || v.unit_normalised !== want.unit) bad.push(`${r.fx.id}: ${e.marker_code} ${e.value_text} ${e.unit} -> ${v.value_normalised} ${v.unit_normalised}, want ${want.value} ${want.unit}`);
    }
    expect(n).toBeGreaterThanOrEqual(120);
    expect(qualified, 'the fixtures hold bounds and they were found').toBeGreaterThan(0);
    expect(bad).toEqual([]);
  });

  it('STORY-017 AC-7 the SI values are found and normalised for at least the recall target of the run', async () => {
    let n = 0; let ok = 0;
    for (const r of await runs()) for (const e of r.fx.expected.values.filter((x) => SI.test(x.unit) && !QUALIFIED.test(x.value_text))) {
      const want = expectedNormalised(e); if (!want) continue;
      n++; const v = found(r, e);
      if (v && v.value_normalised !== null && Math.abs(v.value_normalised - want.value) <= 1e-9 * Math.max(1, want.value)) ok++;
    }
    expect(ok / n, `${ok}/${n}`).toBeGreaterThanOrEqual(targetOf('recall'));
  });

  it('STORY-017 AC-7 the original value and unit are kept next to the normalised ones, exactly as printed', async () => {
    for (const r of await runs()) for (const e of r.fx.expected.values) { const v = found(r, e); if (v && SI.test(e.unit)) { expect(ws(v.value_original), r.fx.id).toBe(ws(e.value_text)); expect(ws(v.unit_original), r.fx.id).toBe(ws(e.unit)); } }
  });

  it('STORY-017 AC-7 every found value that has a marker carries the dictionary\'s LOINC code, and none without one', async () => {
    for (const r of await runs()) for (const v of r.values) {
      if (v.marker_code === null) expect(v.loinc, `${r.fx.id} ${v.raw_name}`).toBeNull();
      else expect(v.loinc, `${r.fx.id} ${v.raw_name}`).toBe(entries.find((x) => x.code === v.marker_code)!.loinc[0]!.code);
    }
  });
});
