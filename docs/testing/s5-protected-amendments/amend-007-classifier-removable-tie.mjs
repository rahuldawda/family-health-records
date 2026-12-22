#!/usr/bin/env node
// Amendment to a PROTECTED test (packages/core/test/STORY-007.page-classifier.test.ts, STORY-007 AC4), qa-lead, 22 Dec 2026, for the team lead to apply (fast path: the classifier change is decided, clinical reviews it in parallel).
// Decision: the qa-lead AGREES with the change in classify.ts (a page that qualifies for two REMOVABLE kinds is removable either way, so it takes the first of blank, cover, graph, summary, disclaimer and is removed).
// Reasoning: STORY-007 AC-4 keeps a page when "the classifier cannot decide (score between the removal thresholds)". A tie between two removable kinds is not undecided about removal, and the golden fixture
// fx18 (cover + blank page, expected removed pages 1, 3, 4) needs it. What AC-4 protects is untouched and is pinned again below: a page that could hold a value is never in the tie (candidates are decided first,
// whatever signals it has), a page with fewer than minSignals signals for every kind stays unknown and is kept, and every other AC4 case in the file is unchanged.
// The old case (a summary heading with prose plus boilerplate gave "unknown, conflict: keep") is replaced by four: the tie removes by the fixed order; a cover that is also blank is the fx18 case; a page with values
// never ties; and one signal for each of two kinds (genuinely undecided) is kept.
//
//   node docs/testing/s5-protected-amendments/amend-007-classifier-removable-tie.mjs --check
//   node docs/testing/s5-protected-amendments/amend-007-classifier-removable-tie.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = ['packages/core/test/STORY-007.page-classifier', 'test.ts'].join('.');

const OLD = `  it('STORY-007 AC4 two kinds that both qualify conflict: the page is kept ("removal signals conflict: keep")', () => {
    expect(kinds([ev(2, { headings: ['summary'], prose: true, boilerplate: true })])).toEqual(['unknown']);
  });
`;
const NEW = `  it('STORY-007 AC4 two REMOVABLE kinds that both qualify: the page is removable either way, so it takes the first kind in the order blank, cover, graph, summary, disclaimer (a summary that is also boilerplate is a summary)', () => {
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
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
