// STORY-007 AC1 and AC2 (golden, S5-A4): zero tolerance. For every digital fixture and the thresholds the product ships (`removalThresholds`), no page that `expected.json` marks `must_keep`, and no page that holds an
// expected value, is removed; the summary- and graph-looking pages that hold values (fx14, fx15, fx16) are kept. With no thresholds set, nothing is removed (DOCUMENT_PIPELINE section 13). The same check runs
// under a spread of other thresholds, so a calibration that only works for one setting is caught. Module under test: classify.ts and removal.ts. Contract: docs/testing/s5/S5-A4.md. Synthetic fixtures only.
import { describe, expect, it } from 'vitest';
import { removalThresholds, type RemovalThresholds } from '../../src/extraction/classify.ts';
import { analyse, digitalFixtures } from './removal-harness.ts';

/** Permissive settings (more removal than any sane calibration). Only the HARD rule is asserted under them: a page that holds an expected value is kept, because a candidate keeps a page whatever the thresholds say. */
const PERMISSIVE: RemovalThresholds[] = [
  { blankInkMax: 0.5, blankTextItemsMax: 200, graphAreaMin: 0.001, graphTextItemsMax: 400, minSignals: 1, maxRemovedFraction: 0.9, removalRateTarget: 0 },
  { blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 2, maxRemovedFraction: 0.75, removalRateTarget: 0 },
];

describe('STORY-007 AC1 and AC2 no page that must be kept is ever removed', () => {
  const fixtures = digitalFixtures();
  it('STORY-007 AC1 there are digital fixtures to run, with pages that must be kept and pages that look like summaries or graphs but hold values', () => {
    expect(fixtures.length).toBeGreaterThanOrEqual(20);
    const kinds = fixtures.flatMap((f) => f.expected.pages.filter((p) => p.must_keep).map((p) => p.kind));
    expect(kinds).toContain('summary_with_values');
    expect(kinds).toContain('graph');
  });

  for (const [label, cfg, wholeRule] of [['the shipped thresholds', removalThresholds, true], ['permissive thresholds (A)', PERMISSIVE[0]!, false], ['permissive thresholds (B)', PERMISSIVE[1]!, false]] as const) {
    it(`STORY-007 AC1 under ${label}: ${wholeRule ? 'every must_keep page and ' : ''}every page with an expected value is kept, for every fixture`, async () => {
      const bad: string[] = [];
      for (const fx of fixtures) {
        const { plan } = await analyse(fx, cfg);
        const protectedPages = new Set([...(wholeRule ? fx.expected.pages.filter((p) => p.must_keep).map((p) => p.page) : []), ...fx.expected.values.map((v) => v.page)]);
        for (const p of plan.remove) if (protectedPages.has(p)) bad.push(`${fx.id} page ${p}`);
        if (plan.remove.length >= fx.expected.pages.length) bad.push(`${fx.id}: every page removed`);
      }
      expect(bad).toEqual([]);
    }, 120_000);
  }

  it('STORY-007 AC2 the pages that look like a summary or a graph but hold values are classified as holding values, never as removable', async () => {
    const wanted = ['fx14-summary', 'fx15-dashboard', 'fx16-graph-with-value'];
    const seen: string[] = [];
    for (const fx of fixtures.filter((f) => wanted.some((w) => f.id.startsWith(w)))) {
      const { classes } = await analyse(fx, PERMISSIVE[0]!);
      for (const p of fx.expected.pages.filter((x) => x.must_keep && ['summary_with_values', 'graph'].includes(x.kind))) {
        seen.push(`${fx.id}:${p.page}`);
        expect(['values', 'summary_with_values'], `${fx.id} page ${p.page}`).toContain(classes[p.page - 1]!.kind);
      }
    }
    expect(seen.length).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it('STORY-007 section 13 with no thresholds set (all null) nothing is removed from any fixture, whatever the pages look like', async () => {
    const nulls: RemovalThresholds = { blankInkMax: null, blankTextItemsMax: null, graphAreaMin: null, graphTextItemsMax: null, minSignals: null, maxRemovedFraction: null, removalRateTarget: null };
    for (const fx of fixtures) expect((await analyse(fx, nulls)).plan.remove, fx.id).toEqual([]);
  }, 120_000);
});
