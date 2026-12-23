// STORY-007 AC1, AC2 (golden): the lookalike pages of fixtures/lookalikes, calibration and held back, under the shipped thresholds, with the evidence the apps build. Zero tolerance for a removed must_keep
// page. The held-back set was not used to set anything; do not tune to it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, removalThresholds } from '../../src/extraction/classify.ts';
import { planRemoval } from '../../src/extraction/removal.ts';
import { paintsPicture, paintsShapes } from '../../src/extraction/text-source.ts';
import { pageImages } from '../../src/pdf/graphics.ts';
import { bytesOf, pagesOf, ROOT, type Fx } from './removal-harness.ts';

describe.each(['calibration', 'held-back'])('STORY-007 lookalikes, %s', (set) => {
  const dir = join(ROOT, 'fixtures/lookalikes', set);
  const fixtures: Fx[] = readdirSync(dir).sort().map((id) => ({ id, pdf: join(dir, id, 'report.pdf'), expected: JSON.parse(readFileSync(join(dir, id, 'expected.json'), 'utf8')) as Fx['expected'] }));
  it('STORY-007 AC1 AC2 no page that must be kept is removed, and some removable page is', async () => {
    const bad: string[] = []; let removed = 0;
    for (const fx of fixtures) {
      const pages = await pagesOf(bytesOf(fx)); const drawn = await pageImages(bytesOf(fx));
      const hasText = pages.some((p) => p.text.items.length > 0);
      const evidence = pages.map((p, i) => evidenceOf({ text: p.text, graphicsAreaFraction: p.graphicsAreaFraction, inkCoverage: null, textState: hasText ? 'ok' : 'too_little', pictures: paintsPicture(drawn.ok ? drawn.pages[i] : null), shapes: paintsShapes(drawn.ok ? drawn.pages[i] : null) }));
      for (const n of planRemoval(classifyPages(evidence, removalThresholds), removalThresholds).remove) {
        removed++;
        if (fx.expected.pages.find((x) => x.page === n)!.must_keep) bad.push(`${fx.id} page ${n}`);
      }
    }
    expect(bad).toEqual([]);
    expect(removed).toBeGreaterThan(0);
  }, 120_000);
});
