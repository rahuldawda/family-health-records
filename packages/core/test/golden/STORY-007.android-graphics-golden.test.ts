// STORY-007 (golden, S5-A7): on every report fixture the drawn-area figure the phone computes in JS (packages/core/src/pdf/graphics.ts) equals the PDF.js figure the web uses, page by page; and the page classifier,
// fed with the phone's figure under the E2E build's provisional thresholds, gives the web's plan on every digital fixture, which for fx18 is pages 3 (blank) and 4 (text-only overview) removed, the values page kept, and the cover left alone (4 lines, one signal: the web does the same with the same thresholds).
// TOLERANCE: 1e-9 absolute on the fraction (the two run the same Float32 box arithmetic; the bound allows only for a different order of summing doubles). The numbers are printed in the test names' failure
// messages only as page numbers and fractions: no text of a fixture is ever printed. Synthetic fixtures only.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { classifyPages, evidenceOf, parseRemovalThresholds } from '../../src/extraction/classify.ts';
import { planRemoval } from '../../src/extraction/removal.ts';
import { graphicsAreaFractions } from '../../src/pdf/graphics.ts';
import { analyse, bytesOf, digitalFixtures, FIXTURES, pagesOf } from './removal-harness.ts';
// @ts-expect-error plain ESM script shared with the web e2e
import * as hostileFx from '../../../../fixtures/hostile/hostile-pdfs.mjs';

const TOL = 1e-9;
/** The provisional thresholds of the E2E builds (web and phone): the same literal as .github/workflows/ci.yml and scripts/ci/test-local.sh. */
const E2E = parseRemovalThresholds({ removal: { blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 2, maxRemovedFraction: 0.75, removalRateTarget: 0 } });
const reportPdfs = (): [string, Uint8Array][] => readdirSync(FIXTURES).filter((d) => existsSync(join(FIXTURES, d, 'report.pdf'))).sort().map((d) => [d, new Uint8Array(readFileSync(join(FIXTURES, d, 'report.pdf')))]);

describe('STORY-007 the phone measures what the web measures', () => {
  it('STORY-007 on every report fixture the phone figure equals the PDF.js figure on every page (tolerance 1e-9)', async () => {
    const bad: string[] = []; let pages = 0; let drawn = 0;
    for (const [id, bytes] of reportPdfs()) {
      const js = await graphicsAreaFractions(bytes);
      if (!js.ok) { bad.push(`${id}: refused ${js.reason}`); continue; }
      const web = await pagesOf(bytes);
      if (js.fractions.length !== web.length) { bad.push(`${id}: ${js.fractions.length} pages against ${web.length}`); continue; }
      web.forEach((w, i) => { pages++; if (w.graphicsAreaFraction > 0) drawn++; const v = js.fractions[i]; if (v === null || v === undefined || Math.abs(v - w.graphicsAreaFraction) > TOL) bad.push(`${id} page ${i + 1}: js ${String(v)} web ${w.graphicsAreaFraction}`); });
    }
    expect(bad).toEqual([]);
    expect(pages, 'the whole set was compared').toBeGreaterThanOrEqual(30);
    expect(drawn, 'and the set has pages with drawn shapes, so the comparison is not only zeros').toBeGreaterThanOrEqual(3);
  }, 120_000);

  it('STORY-007 on the hostile fixtures the phone figure equals the PDF.js figure wherever both read the file, and the phone refuses the others with a code', async () => {
    const bad: string[] = []; let compared = 0;
    for (const [name, make] of Object.entries(hostileFx.ALL as Record<string, () => Uint8Array>)) {
      const bytes = make();
      const js = await graphicsAreaFractions(bytes);
      const web: Awaited<ReturnType<typeof pagesOf>> | null = await pagesOf(bytes).catch(() => null);
      if (!js.ok) { if (web !== null && name !== 'flateBomb') bad.push(`${name}: refused ${js.reason} but PDF.js reads it`); continue; }
      if (web === null) continue;
      compared++;
      if (js.fractions.length !== web.length) { bad.push(`${name}: ${js.fractions.length} pages against ${web.length}`); continue; }
      web.forEach((w, i) => { const v = js.fractions[i]; if (v === null || v === undefined || Math.abs(v - w.graphicsAreaFraction) > TOL) bad.push(`${name} page ${i + 1}: js ${String(v)} web ${w.graphicsAreaFraction}`); });
    }
    expect(bad).toEqual([]);
    expect(compared).toBeGreaterThanOrEqual(3);
  }, 120_000);

  it('STORY-007 under the E2E thresholds, with the phone figure, every digital fixture gets the plan the web figure gives, and fx18 loses its blank and overview pages and keeps its values page', async () => {
    const bad: string[] = []; let fx18: number[] | null = null;
    for (const fx of digitalFixtures()) {
      const web = await analyse(fx, E2E);
      const js = await graphicsAreaFractions(bytesOf(fx));
      if (!js.ok) { bad.push(`${fx.id}: refused ${js.reason}`); continue; }
      const pages = await pagesOf(bytesOf(fx));
      const evidence = pages.map((p, i) => evidenceOf({ text: p.text as never, graphicsAreaFraction: js.fractions[i]!, inkCoverage: null, textState: 'ok' }));
      const classes = classifyPages(evidence, E2E);
      const plan = planRemoval(classes, E2E);
      if (JSON.stringify(plan) !== JSON.stringify(web.plan)) bad.push(`${fx.id}: plan ${JSON.stringify(plan.remove)} against ${JSON.stringify(web.plan.remove)}`);
      // a page that holds lab values is never removed
      const keep = new Set(fx.expected.pages.filter((p) => p.must_keep).map((p) => p.page));
      for (const p of plan.remove) if (keep.has(p)) bad.push(`${fx.id}: removed page ${p} that must be kept`);
      if (fx.id.startsWith('fx18')) { fx18 = plan.remove; }
    }
    expect(bad).toEqual([]);
    // the cover page (4 lines of letterhead, one signal) is kept by the web too under these provisional thresholds: parity, not the answer key, is what this test pins
    expect(fx18).toEqual([3, 4]);
  }, 120_000);

  it('STORY-007 without a figure (null: the phone as it was) fx18 reaches only one signal on its blank and overview pages, so the figure is what makes the difference', async () => {
    const fx = digitalFixtures().find((f) => f.id.startsWith('fx18'))!;
    const pages = await pagesOf(bytesOf(fx));
    const evidence = pages.map((p) => evidenceOf({ text: p.text as never, graphicsAreaFraction: null, inkCoverage: null, textState: 'ok' }));
    const plan = planRemoval(classifyPages(evidence, E2E), E2E);
    expect(plan.remove.length).toBeLessThan(2);
  });
});
