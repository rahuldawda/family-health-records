// STORY-108: the dictionary's `range_scale` windows (docs/clinical/range-scale-mismatch.md). For markers whose units differ by a factor, a window is no wider than the smallest step
// between two factors, so one printed bound can never fit two scales.
import { describe, expect, it } from 'vitest';
import { dictEntries } from '../src/extraction/units.ts';

interface Scale { min: number; below: number; unit: string; basis: string }
const scaled = dictEntries.flatMap((e) => { const s = (e as unknown as { range_scale?: Scale }).range_scale; return s ? [{ e, s }] : []; });

describe('STORY-108 range scale data', () => {
  it('STORY-108 the markers with a scale window', () => {
    expect(scaled.map((x) => x.e.code).sort()).toEqual(['HBA1C', 'HCT', 'LYMPH_ABS', 'NEUT_ABS', 'PLT', 'RBC', 'WBC']);
    for (const { e, s } of scaled) { expect(s.unit, e.code).toBe(e.canonical_unit); expect(s.min, e.code).toBeGreaterThan(0); expect(s.below, e.code).toBeGreaterThan(s.min); expect(s.basis, e.code).not.toBe(''); }
  });

  it.each(['PLT', 'WBC', 'NEUT_ABS', 'LYMPH_ABS'])('STORY-108 %s: no bound fits two of the unit scales', (code) => {
    const { e, s } = scaled.find((x) => x.e.code === code)!;
    const factors = [...new Set(e.accepted_units.map((u) => u.factor_to_canonical!))].sort((a, b) => a - b);
    expect(factors.length).toBeGreaterThan(1);
    for (let i = 1; i < factors.length; i++) expect(s.below / s.min).toBeLessThanOrEqual(factors[i]! / factors[i - 1]!);
  });
});
