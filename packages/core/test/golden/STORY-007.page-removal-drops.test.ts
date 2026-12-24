// STORY-007 AC3 (golden, S5-A4; narrowed 23 Dec 2026 to provably blank pages): the BLANK pages `expected.json` lists in `expected_removed_pages` are removed at a rate of at least the target in the
// pipeline config (`removalThresholds.removalRateTarget`, set from golden runs) and never below the floor below; nothing outside the pages marked removable is removed (precision 1). With the shipped
// thresholds still unset (null) the product removes nothing by signals and the rate check is skipped by its own target (null), but "nothing outside the removable pages" still holds.
// Contract: docs/testing/s5/S5-A4.md. Synthetic fixtures only.
import { describe, expect, it } from 'vitest';
import { removalThresholds } from '../../src/extraction/classify.ts';
import { analyse, digitalFixtures } from './removal-harness.ts';

/** The qa-lead's floor: once thresholds are set, at least this share of the listed pages must be removed, whatever target the developer records. Only the developer may not lower it. */
const FLOOR = 0.5;

describe('STORY-007 AC3 the removable pages go, and only those', () => {
  const fixtures = digitalFixtures();
  it('STORY-007 AC3 the fixtures list removable pages (at least 4 in at least 2 documents), the answer key of this test', () => {
    const listed = fixtures.flatMap((f) => f.expected.expected_removed_pages.map((p) => `${f.id}:${p}`));
    expect(listed.length).toBeGreaterThanOrEqual(4);
    expect(new Set(listed.map((l) => l.split(':')[0])).size).toBeGreaterThanOrEqual(2);
  });

  it('STORY-007 AC3 nothing is removed that is not marked removable (must_keep false) in expected.json, under the shipped thresholds', async () => {
    const bad: string[] = [];
    for (const fx of fixtures) {
      const { plan } = await analyse(fx, removalThresholds);
      const removable = new Set(fx.expected.pages.filter((p) => !p.must_keep).map((p) => p.page));
      for (const p of plan.remove) if (!removable.has(p)) bad.push(`${fx.id} page ${p}`);
    }
    expect(bad).toEqual([]);
  }, 120_000);

  it('STORY-007 AC3 the removal rate over the listed blank pages is at least the recorded target, and at least the floor once thresholds are set; with none set the plan is empty', async () => {
    let listed = 0; let removed = 0; let any = 0;
    for (const fx of fixtures) {
      const { plan } = await analyse(fx, removalThresholds);
      any += plan.remove.length;
      const kindOf = (p: number) => fx.expected.pages.find((x) => x.page === p)!.kind;
      for (const p of plan.remove) expect(kindOf(p), `${fx.id} page ${p}: only blank pages go`).toBe('blank');
      for (const p of fx.expected.expected_removed_pages.filter((n) => kindOf(n) === 'blank')) { listed++; if (plan.remove.includes(p)) removed++; }
    }
    const thresholdsSet = removalThresholds.minSignals !== null && removalThresholds.maxRemovedFraction !== null;
    if (!thresholdsSet) { expect(any, 'no thresholds set: nothing is removed by signals').toBe(0); return; }
    expect(listed, 'the answer key lists a blank page').toBeGreaterThan(0);
    const rate = removed / listed;
    expect(removalThresholds.removalRateTarget, 'the target is recorded once thresholds are set').not.toBeNull();
    expect(rate, `${removed}/${listed}`).toBeGreaterThanOrEqual(Math.max(FLOOR, removalThresholds.removalRateTarget ?? 0));
  }, 120_000);

  it('STORY-007 AC3 the plan names a kind for every removed page, and the kind is the one expected.json gives (a graph page is not called a cover)', async () => {
    for (const fx of fixtures) {
      const { plan } = await analyse(fx, removalThresholds);
      expect(plan.kinds.length).toBe(plan.remove.length);
      plan.remove.forEach((p, i) => { const want = fx.expected.pages.find((x) => x.page === p)!.kind; expect(plan.kinds[i], `${fx.id} page ${p}`).toBe(want); });
    }
  }, 120_000);
});
