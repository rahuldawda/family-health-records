// STORY-108: the dictionary's `range_scale` field (docs/clinical/range-scale-mismatch.md). Every marker whose units differ in scale has a window, or is on the hold list below with its
// reason, so a unit added later cannot be forgotten. A window is never wider than the step from the canonical unit to another, so one printed bound cannot fit both.
import { describe, expect, it } from 'vitest';
import possible from '../src/extraction/possible-ranges.json' with { type: 'json' };
import { dictEntries } from '../src/extraction/units.ts';

interface Scale { min?: number; below?: number; unit?: string; basis?: string; hold?: string }
const scaleOf = (e: unknown): Scale | undefined => (e as { range_scale?: Scale }).range_scale;
const RANGES = possible.ranges as unknown as Record<string, { basis: { file: string; high: number }[] }>;
/** The window hangs on the OHDSI high, the number near usual ranges; a wider "can this exist" limit from another source must not move it. */
const ohdsiHigh = (code: string): number => Math.max(...RANGES[code]!.basis.filter((b) => b.file !== 'mimic-code').map((b) => b.high));
/** Size cannot decide the scale for these: a range with no unit of its own gives no High or Low. Change this list only with a reason in the dictionary. */
const HOLD = ['BILI_INDIRECT', 'FT3', 'URINE_GLUCOSE', 'VITB12', 'VITD2_25OH', 'VITD3_25OH'];
/** Window from a cited usual upper limit (counts, bilirubin, BUN, T4, free T4, vitamin D), or from arithmetic on the units (HbA1c, HCT), not from another marker's or this marker's possible range. */
const OWN_NUMBERS = ['BILI_TOTAL', 'BUN', 'FT4', 'HBA1C', 'HCT', 'LYMPH_ABS', 'NEUT_ABS', 'PLT', 'RBC', 'T4_TOTAL', 'VITD_25OH', 'WBC'];
/** No possible range of their own: the one borrowed, and why, is in the entry's basis. */
const BORROWED: Record<string, string> = { NON_HDL_C: 'CHOL_TOTAL', EAG: 'GLU_FASTING' };

const factorsOf = (e: (typeof dictEntries)[number]) => [...new Set(e.accepted_units.map((u) => u.factor_to_canonical))];
const mixed = dictEntries.filter((e) => factorsOf(e).length > 1);
const stepOf = (e: (typeof dictEntries)[number]) => Math.min(...factorsOf(e).filter((f): f is number => f !== null && f !== 1).map((f) => Math.max(f, 1 / f)));

describe('STORY-108 range scale data', () => {
  it.each(mixed.map((e) => e.code))('STORY-108 %s has units of more than one scale: it has a window or is on the hold list', (code) => {
    const s = scaleOf(mixed.find((e) => e.code === code));
    expect(s, `${code} has no range_scale`).toBeDefined();
    if (HOLD.includes(code)) { expect(s!.hold, code).toBeTruthy(); expect(s!.min).toBeUndefined(); return; }
    expect(s!.hold, `${code} holds but is not on the list`).toBeUndefined();
    expect(s!.min).toBeGreaterThan(0); expect(s!.below).toBeGreaterThan(s!.min!); expect(s!.basis).toBeTruthy();
  });

  it.each([['BILI_TOTAL', [1.2, 1.0]], ['BUN', [24, 20]], ['T4_TOTAL', [12]], ['FT4', [2.4]], ['VITD_25OH', [60]]] as const)('STORY-108 %s: every cited upper limit lies inside the window', (code, limits) => {
    const s = scaleOf(dictEntries.find((e) => e.code === code))!;
    for (const v of limits) expect(v >= s.min! && v < s.below!, `${code} ${v} in [${s.min}, ${s.below})`).toBe(true);
  });

  it('STORY-108 the hold list names only markers that hold', () => {
    expect(dictEntries.filter((e) => scaleOf(e)?.hold).map((e) => e.code).sort()).toEqual(HOLD);
  });

  const windows = dictEntries.filter((e) => scaleOf(e)?.min !== undefined);

  it.each(windows.map((e) => e.code))('STORY-108 %s: the window is in the canonical unit and no wider than the smallest step between units', (code) => {
    const e = windows.find((x) => x.code === code)!;
    const s = scaleOf(e)!;
    expect(s.unit).toBe(e.canonical_unit);
    // RBC has one scale among its units (the /cumm range is not an accepted unit) and HbA1c converts by formula: no factor to compare
    if (!factorsOf(e).every((f) => f !== null) || factorsOf(e).length < 2) return;
    expect(s.below! / s.min!).toBeLessThanOrEqual(stepOf(e) * (1 + 1e-9));
  });

  it.each(windows.map((e) => e.code).filter((c) => !OWN_NUMBERS.includes(c)))('STORY-108 %s: the top of the window is the OHDSI possible-range high, no new number', (code) => {
    expect(scaleOf(windows.find((e) => e.code === code))!.below).toBe(ohdsiHigh(BORROWED[code] ?? code));
  });
});
