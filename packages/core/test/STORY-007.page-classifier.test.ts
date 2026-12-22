// STORY-007 AC4, AC5, AC8 and DOCUMENT_PIPELINE section 4 and section 13 (S5-A4): which pages may be removed, and the rules that keep a page. Pure functions, no PDF.
// Modules under test (contract: docs/testing/s5/S5-A4.md):
//   packages/core/src/extraction/classify.ts   candidatesOf(page: PositionedText): number     the permissive candidate detector (a number with a unit, a range, a marker name or an H/L flag on its line)
//                                              evidenceOf(input): PageEvidence                 signals from the text layer and two numbers measured elsewhere
//                                              classifyPages(evidence: PageEvidence[], cfg: RemovalThresholds): PageClass[]
//   packages/core/src/extraction/removal.ts    planRemoval(classes: PageClass[], cfg: RemovalThresholds): RemovalPlan
// The thresholds in these tests are the test's own numbers, not calibrated values; with none set (null) nothing is removed by signals (section 13).
import { describe, expect, it } from 'vitest';
import { candidatesOf, classifyPages, evidenceOf, type PageEvidence, type RemovalThresholds } from '../src/extraction/classify.ts';
import { planRemoval } from '../src/extraction/removal.ts';

const CFG: RemovalThresholds = { blankInkMax: 0.01, blankTextItemsMax: 0, graphAreaMin: 0.15, graphTextItemsMax: 40, minSignals: 2, maxRemovedFraction: 0.5, removalRateTarget: 0.5 };
const NULLS: RemovalThresholds = { blankInkMax: null, blankTextItemsMax: null, graphAreaMin: null, graphTextItemsMax: null, minSignals: null, maxRemovedFraction: null, removalRateTarget: null };
const ev = (page: number, o: Partial<PageEvidence> = {}): PageEvidence => ({
  page, textState: 'ok', candidates: 0, inkCoverage: null, textItems: 30, graphicsAreaFraction: 0, axisNumbersOnly: false, titleWords: [], headings: [], prose: false, letterheadOnly: false, boilerplate: false, isFirstPage: page === 1, ...o,
});
const BLANK = (page: number) => ev(page, { inkCoverage: 0.001, textItems: 0 });
const GRAPH = (page: number) => ev(page, { graphicsAreaFraction: 0.3, textItems: 12, axisNumbersOnly: true, titleWords: ['trend'] });
const VALUES = (page: number) => ev(page, { candidates: 6, textItems: 80 });
const kinds = (e: PageEvidence[], cfg = CFG) => classifyPages(e, cfg).map((c) => c.kind);
const line = (y: number, ...texts: string[]) => texts.map((text, i) => ({ text, x: 40 + i * 120, y, w: text.length * 5, h: 9 }));
const text = (...rows: string[][]) => ({ page: 1, width: 595, height: 842, items: rows.flatMap((r, i) => line(60 + i * 16, ...r)) });

describe('STORY-007 AC5 a page with a lab-value candidate is kept, whatever else it looks like', () => {
  it.each([
    ['a marker name and a number', [['Hemoglobin', '13.2']]],
    ['a number and a unit, no name', [['13.2', 'g/dL']]],
    ['a number and a range', [['Result', '6.8', '4.0 - 5.6']]],
    ['a number with a printed flag', [['Some test', '9.1', 'H']]],
    ['a marker name, number, unit and range', [['Total Cholesterol', '182', 'mg/dL', '< 200']]],
  ])('STORY-007 AC5 candidatesOf finds %s', (_n, rows) => {
    expect(candidatesOf(text(...rows))).toBeGreaterThanOrEqual(1);
  });
  it.each([
    ['page numbers', [['Page', '2', 'of', '5']]], ['a date line', [['Report', 'date', '14', 'Mar', '2026']]], ['a phone number', [['Phone', '022', '5555', '0100']]],
    ['year axis labels', [['2019', '2020', '2021', '2022']]], ['an accreditation line', [['Laboratory', 'accreditation', 'No.', '4521']]], ['prose', [['Detailed', 'results', 'are', 'on', 'the', 'previous', 'pages.']]],
  ])('STORY-007 AC5 candidatesOf finds nothing in %s', (_n, rows) => {
    expect(candidatesOf(text(...rows))).toBe(0);
  });
  it('STORY-007 AC5 candidatesOf counts rows, and an empty page has none', () => {
    expect(candidatesOf(text(['Hemoglobin', '13.2', 'g/dL'], ['Hematocrit', '41', '%'], ['Report', 'summary']))).toBe(2);
    expect(candidatesOf({ page: 1, width: 595, height: 842, items: [] })).toBe(0);
  });

  it.each(['blank', 'graph', 'summary', 'cover', 'disclaimer'])('STORY-007 AC5 a page that looks like a %s but has a candidate is classified as a values page and never removed', (look) => {
    const looks: Record<string, Partial<PageEvidence>> = {
      blank: { inkCoverage: 0.001, textItems: 0 }, graph: { graphicsAreaFraction: 0.4, axisNumbersOnly: true, titleWords: ['trend', 'chart'] }, summary: { headings: ['summary'], prose: true },
      cover: { letterheadOnly: true }, disclaimer: { boilerplate: true, prose: true },
    };
    const e = [ev(1, { ...looks[look], candidates: 1 }), VALUES(2), BLANK(3)];
    const [c] = classifyPages(e, CFG);
    expect(['values', 'summary_with_values']).toContain(c!.kind);
    expect(planRemoval(classifyPages(e, CFG), CFG).remove).not.toContain(1);
  });
  it('STORY-007 AC5 even a class that says "blank" is not removed when the page has a candidate (the plan checks the count itself)', () => {
    const classes = [{ page: 1, kind: 'blank', signals: ['ink', 'no_text'], candidates: 2 }, { page: 2, kind: 'values', signals: [], candidates: 5 }] as never;
    expect(planRemoval(classes, CFG).remove).toEqual([]);
  });
  it('STORY-007 AC5 a page whose text could not be read, or too little of it, is kept: absence cannot be proved', () => {
    for (const textState of ['failed', 'too_little'] as const) {
      const e = [ev(1, { ...BLANK(1), textState }), VALUES(2)];
      expect(kinds(e)[0], textState).toBe('unknown');
      expect(planRemoval(classifyPages(e, CFG), CFG).remove, textState).toEqual([]);
    }
  });
});

describe('STORY-007 AC3 and section 4.3 the removable kinds need two independent signals', () => {
  it('STORY-007 AC3 a blank page, a graph page, a summary, a cover and a disclaimer are recognised from two signals each', () => {
    const e = [
      ev(1, { letterheadOnly: true }), VALUES(2), BLANK(3), GRAPH(4), ev(5, { headings: ['summary'], prose: true }), ev(6, { boilerplate: true, prose: true, isFirstPage: false }),
    ];
    expect(kinds(e)).toEqual(['cover', 'values', 'blank', 'graph', 'summary', 'disclaimer']);
  });
  it('STORY-007 AC3 each class names the signals it used, and they are at least minSignals', () => {
    const cs = classifyPages([BLANK(1), GRAPH(2)], CFG);
    for (const c of cs) { expect(c.signals.length).toBeGreaterThanOrEqual(CFG.minSignals!); expect(new Set(c.signals).size).toBe(c.signals.length); }
    expect(cs[0]!.signals).toEqual(expect.arrayContaining(['ink', 'no_text']));
    expect(cs[1]!.signals).toEqual(expect.arrayContaining(['graphics_area']));
  });
  it('STORY-007 AC4 one signal is not enough: the page is kept (the classifier cannot decide)', () => {
    expect(kinds([ev(1, { inkCoverage: 0.001, textItems: 5, graphicsAreaFraction: null }), ev(2, { headings: ['summary'] }), ev(3, { letterheadOnly: true, isFirstPage: false }), ev(4, { graphicsAreaFraction: 0.5, textItems: 200 })])).toEqual(['unknown', 'unknown', 'unknown', 'unknown']);
  });
  it('STORY-007 AC4 a graph needs its area signal: title words and few text items alone do not make one', () => {
    expect(kinds([ev(1, { graphicsAreaFraction: 0.01, textItems: 3, titleWords: ['chart'], axisNumbersOnly: true })])).toEqual(['unknown']);
  });
  it('STORY-007 AC4 two REMOVABLE kinds that both qualify: the page is removable either way, so it takes the first kind in the order blank, cover, graph, summary, disclaimer (a summary that is also boilerplate is a summary)', () => {
    expect(kinds([ev(2, { headings: ['summary'], prose: true, boilerplate: true })])).toEqual(['summary']);
  });
  it('STORY-007 AC4 fx18: a first page that is a letterhead cover AND blank (two signals each) is removed as blank; the golden fixture fx18 expects pages 1, 3 and 4 removed', () => {
    const tie = ev(1, { letterheadOnly: true, isFirstPage: true, inkCoverage: 0.001, textItems: 5, graphicsAreaFraction: 0 });
    expect(kinds([tie])).toEqual(['blank']);
    expect(classifyPages([tie], CFG)[0]!.signals.length).toBeGreaterThanOrEqual(CFG.minSignals!);
  });
  it('STORY-007 AC4 a page that could hold values never reaches the tie: candidates decide first, so a summary-and-boilerplate page with a value candidate is kept as values', () => {
    expect(kinds([ev(2, { candidates: 3, headings: ['summary'], prose: true, boilerplate: true })])).toEqual(['summary_with_values']);
    expect(kinds([ev(2, { candidates: 3, boilerplate: true, prose: true, letterheadOnly: true })])).toEqual(['values']);
  });
  it('STORY-007 AC4 genuinely undecided is still kept: one signal for each of two kinds (neither reaches minSignals) is unknown', () => {
    expect(kinds([ev(2, { headings: ['summary'], boilerplate: true })])).toEqual(['unknown']);
  });
  it.each([
    ['ink exactly at blankInkMax is not "below" it', ev(1, { inkCoverage: 0.01, textItems: 5 })],
    ['graphics area exactly at graphAreaMin is not "above" it', ev(1, { graphicsAreaFraction: 0.15, textItems: 12, axisNumbersOnly: true })],
  ])('STORY-007 AC4 ties keep the page: %s', (_n, e) => {
    expect(kinds([e])).toEqual(['unknown']);
  });
  it('STORY-007 AC4 just inside the thresholds, the same pages are recognised (the boundary is where the test says)', () => {
    expect(kinds([ev(1, { inkCoverage: 0.0099, textItems: 0 }), ev(2, { graphicsAreaFraction: 0.1501, textItems: 12, axisNumbersOnly: true })])).toEqual(['blank', 'graph']);
  });
  it('STORY-007 AC4 a signal that was not measured (null) is not met', () => {
    expect(kinds([ev(1, { inkCoverage: null, textItems: 0, graphicsAreaFraction: null })])).toEqual(['unknown']);
  });
});

describe('STORY-007 section 13 with no thresholds set, nothing is removed by signals', () => {
  it.each(['minSignals', 'maxRemovedFraction'] as const)('STORY-007 a null %s alone stops all removal: the number of signals, or the limit on how much may go, is not known', (key) => {
    const cfg = { ...CFG, [key]: null } as RemovalThresholds;
    const e = [BLANK(1), VALUES(2), GRAPH(3), VALUES(4), VALUES(5), ev(6, { headings: ['summary'], prose: true, isFirstPage: false })];
    expect(planRemoval(classifyPages(e, cfg), cfg).remove).toEqual([]);
  });
  it('STORY-007 all thresholds null: every page is unknown, the plan removes nothing and says why', () => {
    const e = [BLANK(1), GRAPH(2), VALUES(3), ev(4, { headings: ['summary'], prose: true })];
    expect(kinds(e, NULLS)).toEqual(['unknown', 'unknown', 'values', 'unknown']); // the hard rule (a candidate keeps the page) needs no threshold
    expect(planRemoval(classifyPages(e, NULLS), NULLS)).toMatchObject({ remove: [], note: 'no_thresholds' });
  });
});

describe('STORY-007 AC8 and section 4.5 conservative limits', () => {
  it('STORY-007 AC8 a document where every page would be removed is kept whole (never reduced to zero pages)', () => {
    const e = [BLANK(1), GRAPH(2), BLANK(3)];
    const cfg = { ...CFG, maxRemovedFraction: 1 };
    expect(planRemoval(classifyPages(e, cfg), cfg)).toMatchObject({ remove: [], note: 'all_pages' });
  });
  it('STORY-007 AC8 a one-page document that looks blank is kept', () => {
    expect(planRemoval(classifyPages([BLANK(1)], { ...CFG, maxRemovedFraction: 1 }), { ...CFG, maxRemovedFraction: 1 }).remove).toEqual([]);
  });
  it('STORY-007 more than maxRemovedFraction of the document: nothing is removed and the note says so; exactly the fraction is allowed', () => {
    const three = [BLANK(1), VALUES(2), BLANK(3), BLANK(4)]; // 3 of 4 = 0.75
    expect(planRemoval(classifyPages(three, CFG), CFG)).toMatchObject({ remove: [], note: 'too_many' });
    const half = [BLANK(1), VALUES(2), BLANK(3), VALUES(4)]; // 2 of 4 = 0.5, not more than 0.5
    expect(planRemoval(classifyPages(half, CFG), CFG)).toMatchObject({ remove: [1, 3], note: null });
  });
  it('STORY-007 the plan lists pages in ascending order, the kinds in the same order, and keeps order of the rest (no page is moved)', () => {
    const e = [ev(1, { letterheadOnly: true }), VALUES(2), VALUES(3), BLANK(4), VALUES(5), VALUES(6), VALUES(7)];
    const plan = planRemoval(classifyPages(e, CFG), CFG);
    expect(plan.remove).toEqual([1, 4]);
    expect(plan.kinds).toEqual(['cover', 'blank']);
  });
  it('STORY-007 a values page, a summary with values and an unknown page are never in a plan, whatever the thresholds', () => {
    const classes = [{ page: 1, kind: 'values', signals: [], candidates: 0 }, { page: 2, kind: 'summary_with_values', signals: [], candidates: 0 }, { page: 3, kind: 'unknown', signals: [], candidates: 0 }, { page: 4, kind: 'blank', signals: ['ink', 'no_text'], candidates: 0 }, { page: 5, kind: 'values', signals: [], candidates: 3 }, { page: 6, kind: 'values', signals: [], candidates: 3 }, { page: 7, kind: 'values', signals: [], candidates: 3 }] as never;
    expect(planRemoval(classes, { ...CFG, maxRemovedFraction: 1 }).remove).toEqual([4]);
  });
  it('STORY-007 an empty document has an empty plan', () => {
    expect(planRemoval([], CFG)).toMatchObject({ remove: [] });
  });
});

describe('STORY-007 evidence from a text layer', () => {
  const input = (rows: string[][], o: Record<string, unknown> = {}) => ({ text: { ...text(...rows), page: 3 }, graphicsAreaFraction: 0, inkCoverage: null, textState: 'ok' as const, ...o });
  it('STORY-007 the page number, first-page flag, item count and candidate count come from the page', () => {
    const e = evidenceOf(input([['Hemoglobin', '13.2', 'g/dL'], ['Notes']]));
    expect(e).toMatchObject({ page: 3, isFirstPage: false, candidates: 1, textState: 'ok' });
    expect(e.textItems).toBe(4);
    expect(evidenceOf({ ...input([['x']]), text: { ...text(['x']), page: 1 } }).isFirstPage).toBe(true);
  });
  it.each([['LIPID TREND', 'trend'], ['Total cholesterol chart', 'chart'], ['Histogram of values', 'histogram'], ['Graph of results', 'graph']])('STORY-007 the title %j gives the title word %s', (title, word) => {
    expect(evidenceOf(input([[title]])).titleWords).toContain(word);
  });
  it.each([['REPORT SUMMARY', 'summary'], ['Interpretation', 'interpretation'], ['Comments', 'comments'], ['Advice', 'advice'], ['Key findings', 'key findings'], ['*** End of report ***', 'end of report']])('STORY-007 the heading %j gives %s', (heading, key) => {
    expect(evidenceOf(input([[heading]])).headings).toContain(key);
  });
  it('STORY-007 a page of rows has no heading and no title word (nothing is invented)', () => {
    const e = evidenceOf(input([['Hemoglobin', '13.2', 'g/dL'], ['Hematocrit', '41', '%']]));
    expect(e.headings).toEqual([]); expect(e.titleWords).toEqual([]);
  });
  it('STORY-007 the measured numbers and the text state are passed through', () => {
    expect(evidenceOf(input([['x']], { graphicsAreaFraction: 0.4, inkCoverage: 0.02, textState: 'too_little' }))).toMatchObject({ graphicsAreaFraction: 0.4, inkCoverage: 0.02, textState: 'too_little' });
  });
  it('STORY-007 a page with no text items at all reads as no text, not as a failure', () => {
    const e = evidenceOf({ text: { page: 2, width: 595, height: 842, items: [] }, graphicsAreaFraction: 0, inkCoverage: 0, textState: 'ok' });
    expect(e).toMatchObject({ textItems: 0, candidates: 0, textState: 'ok' });
  });
});
