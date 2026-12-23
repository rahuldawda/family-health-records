// STORY-007 AC1 to AC3 (golden): the report fixtures and every lookalike set (calibration, held back, adversarial) under the shipped rule, with the proof and the evidence the apps build. Zero tolerance for a
// removed patient (must_keep) page, and the pages that do go are listed here one by one.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, removalThresholds } from '../../src/extraction/classify.ts';
import { planRemoval } from '../../src/extraction/removal.ts';
import { paintsPicture } from '../../src/extraction/text-source.ts';
import { blankPages } from '../../src/pdf/blank.ts';
import { pageImages } from '../../src/pdf/graphics.ts';
import { bytesOf, digitalFixtures, pagesOf, ROOT, type Fx } from './removal-harness.ts';

const lookalikes = (set: string): Fx[] => readdirSync(join(ROOT, 'fixtures/lookalikes', set)).sort().map((id) => {
  const dir = join(ROOT, 'fixtures/lookalikes', set, id);
  return { id, pdf: join(dir, 'report.pdf'), expected: JSON.parse(readFileSync(join(dir, 'expected.json'), 'utf8')) as Fx['expected'] };
});

describe.each([
  ['reports', digitalFixtures(), ['fx18-cover-summary-blank-removed-digital:3']],
  ['calibration', lookalikes('calibration'), ['la25-blank-a:2']],
  ['held-back', lookalikes('held-back'), ['la26-blank-b:2']],
  ['adversarial', lookalikes('adversarial'), []],
])('STORY-007 %s', (_set, fixtures, goes) => {
  it('STORY-007 AC1 AC2 no patient page is removed, and only these blank pages go', async () => {
    const gone: string[] = []; const bad: string[] = [];
    expect(fixtures.length).toBeGreaterThan(0);
    for (const fx of fixtures) {
      const bytes = bytesOf(fx);
      const [pages, drawn, blank] = [await pagesOf(bytes), await pageImages(bytes), await blankPages(bytes)];
      const hasText = pages.some((p) => p.text.items.length > 0);
      const evidence = pages.map((p, i) => evidenceOf({ text: p.text, graphicsAreaFraction: p.graphicsAreaFraction, inkCoverage: null, textState: hasText ? 'ok' : 'too_little', pictures: paintsPicture(drawn.ok ? drawn.pages[i] : null), provablyBlank: blank.ok && blank.blank[i] === true }));
      for (const n of planRemoval(classifyPages(evidence, removalThresholds), removalThresholds).remove) {
        gone.push(`${fx.id}:${n}`);
        if (fx.expected.pages.find((x) => x.page === n)!.must_keep) bad.push(`${fx.id}:${n}`);
      }
    }
    expect(bad).toEqual([]);
    expect(gone).toEqual(goes);
  }, 120_000);
});
