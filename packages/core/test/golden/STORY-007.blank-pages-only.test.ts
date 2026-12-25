// STORY-007 AC3 as the owner changed it (OD-041): only blank pages are removed. Pages that only hold a graph or a summary (and cover and disclaimer pages) are KEPT. Synthetic fixtures only; the plan is made by the
// product functions through the golden harness. The last case is the report with TWO blank pages (AC7), kept outside the golden value set.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { removalThresholds, type RemovalThresholds } from '../../src/extraction/classify.ts';
import { analyse, digitalFixtures, ROOT, type Fx } from './removal-harness.ts';

/** What the apps use when the E2E build passes its own numbers: the numbers, with `blankOnly` forced on. Permissive on purpose. */
const FORCED: RemovalThresholds = { blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 1, maxRemovedFraction: 0.9, removalRateTarget: 0, blankOnly: true };
const CONFIGS = [['the shipped thresholds', removalThresholds], ['permissive numbers with blankOnly forced, as the apps force it', FORCED]] as const;

describe('STORY-007 AC3 blank pages go; graph-only and summary-only pages are kept (OD-041)', () => {
  const fixtures = digitalFixtures();
  const listed = (kinds: string[]) => fixtures.flatMap((fx) => fx.expected.pages.filter((p) => !p.must_keep && kinds.includes(p.kind)).map((p) => ({ fx, page: p.page, kind: p.kind })));

  it('STORY-007 AC3 the fixtures hold a blank page, a graph-only page and a summary-only page, so that the checks below check something', () => {
    for (const kind of ['blank', 'graph', 'summary']) expect(listed([kind]).length, kind).toBeGreaterThan(0);
  });

  for (const [label, cfg] of CONFIGS) {
    it(`STORY-007 AC3 under ${label}: every listed blank page is removed`, async () => {
      for (const { fx, page } of listed(['blank'])) expect((await analyse(fx, cfg)).plan.remove, `${fx.id} page ${page}`).toContain(page);
    }, 120_000);

    it(`STORY-007 AC3 under ${label}: every graph-only, summary-only, cover and disclaimer page is kept`, async () => {
      for (const { fx, page, kind } of listed(['graph', 'summary', 'cover', 'disclaimer'])) expect((await analyse(fx, cfg)).plan.remove, `${fx.id} page ${page} (${kind})`).not.toContain(page);
    }, 120_000);
  }

  it('STORY-007 AC7 AC3 a report with two blank pages, a graph-only page and a summary-only page (fixtures/page-removal) loses exactly the two blank pages', async () => {
    const dir = join(ROOT, 'fixtures/page-removal/pr01-two-blank-pages-digital');
    const fx: Fx = { id: 'pr01-two-blank-pages-digital', pdf: join(dir, 'report.pdf'), expected: JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Fx['expected'] };
    expect(fx.expected.expected_removed_pages).toEqual([2, 5]);
    expect((await analyse(fx, removalThresholds)).plan).toMatchObject({ remove: [2, 5], kinds: ['blank', 'blank'] });
  }, 120_000);
});
