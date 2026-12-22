// STORY-007 (team lead decision, S5-A7): when two REMOVABLE kinds both qualify for a page (a cover that is also nearly blank), the page is removed, as the first of them in the order blank, cover, graph, summary, disclaimer.
// A page that could hold lab values (candidates above 0) is a values page before any signal is read, so it is kept in every tie. Synthetic evidence only.
import { describe, expect, it } from 'vitest';
import { classifyPages, parseRemovalThresholds, type PageEvidence } from '../src/extraction/classify.ts';
import { planRemoval } from '../src/extraction/removal.ts';
import { analyse, digitalFixtures } from './golden/removal-harness.ts';

const cfg = parseRemovalThresholds({ removal: { blankInkMax: 0.2, blankTextItemsMax: 20, graphAreaMin: 0.01, graphTextItemsMax: 100, minSignals: 2, maxRemovedFraction: 0.75, removalRateTarget: 0 } });
const ev = (o: Partial<PageEvidence> & { page: number }): PageEvidence => ({
  textState: 'ok', candidates: 0, inkCoverage: null, textItems: 4, graphicsAreaFraction: 0, axisNumbersOnly: false, titleWords: [], headings: [], prose: false, letterheadOnly: false, boilerplate: false, isFirstPage: false, ...o,
});
const kinds = (e: PageEvidence[]) => classifyPages(e, cfg).map((c) => c.kind);

describe('STORY-007 a tie between removable kinds is removed, a tie with values is kept', () => {
  it('STORY-007 a cover that is also nearly blank (both kinds have two signals) is a removable verdict, and the plan removes it', () => {
    const pages = [ev({ page: 1, letterheadOnly: true, isFirstPage: true }), ev({ page: 2, candidates: 6, textItems: 50, prose: true }), ev({ page: 3, textItems: 0 }), ev({ page: 4, textItems: 40 })];
    const classes = classifyPages(pages, cfg);
    expect(classes.map((c) => c.kind)).toEqual(['blank', 'values', 'blank', 'unknown']);
    expect(planRemoval(classes, cfg).remove).toEqual([1, 3]);
  });
  it('STORY-007 other ties between removable kinds (summary and disclaimer, graph and summary) are removable too', () => {
    expect(kinds([ev({ page: 2, textItems: 40, headings: ['summary'], prose: true, boilerplate: true })])).toEqual(['summary']);
    expect(kinds([ev({ page: 2, textItems: 40, graphicsAreaFraction: 0.3, axisNumbersOnly: true, headings: ['summary'], prose: true })])).toEqual(['graph']);
  });
  it('STORY-007 a page with a value candidate is a values page whatever else it looks like: a cover and blank tie plus a candidate is kept', () => {
    expect(kinds([ev({ page: 1, candidates: 1, letterheadOnly: true, isFirstPage: true })])).toEqual(['values']);
    expect(kinds([ev({ page: 2, candidates: 2, headings: ['summary'], prose: true, boilerplate: true })])).toEqual(['summary_with_values']);
    expect(planRemoval(classifyPages([ev({ page: 1, candidates: 1, letterheadOnly: true, isFirstPage: true }), ev({ page: 2, textItems: 0 })], cfg), cfg).remove).not.toContain(1);
  });
  it('STORY-007 text that failed or was too little is never a removal, tie or not', () => {
    expect(kinds([ev({ page: 1, textState: 'too_little', letterheadOnly: true, isFirstPage: true })])).toEqual(['unknown']);
  });
  it('STORY-007 on every digital fixture the plan removes pages marked removable only, never one that must be kept or that holds values', async () => {
    const bad: string[] = [];
    for (const fx of digitalFixtures()) {
      const { plan } = await analyse(fx, cfg);
      const keep = new Set(fx.expected.pages.filter((p) => p.must_keep).map((p) => p.page));
      for (const p of plan.remove) if (keep.has(p)) bad.push(`${fx.id}: removed page ${p} that must be kept`);
      const valuePages = new Set(fx.expected.values.map((v) => v.page));
      for (const p of plan.remove) if (valuePages.has(p)) bad.push(`${fx.id}: removed page ${p} that holds values`);
    }
    expect(bad).toEqual([]);
  }, 120_000);
});
