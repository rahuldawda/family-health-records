// STORY-026 AC-8, STORY-027 AC-1, 2 (S5-B7, core): the summary line a chart is described by, the person line, the words of a Trends list row, and the catalogue holding the contract's words.
// Plan: docs/testing/s5/S5-B7.md (TC-3, TC-8, TC-9). Contract: docs/design/contracts/S5-B7.md sections 1 and 2.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/point-text.ts
//   summaryLine(o: { personName: string | null; markerName: string; count: number; latest: string; unit: string; statusWord: string }) -> string
//       "Ravi, LDL cholesterol: 6 results, latest 142 mg/dL, High"; one result: "1 result"; with personName null (one person can be chosen) there is no "Ravi, " at the start.
//   personLine(o: { name: string; isYou: boolean }) -> string      "For Ravi"; own person: "For Asha (you)"
//   rowTexts(o: { count: number; latest: string; unit: string; lastDate: string }) -> { count: string; latest: string; last: string }      "6 results" | "142 mg/dL" | "Last: 14 Jun 2026"; "1 result"
// The catalogue: packages/i18n/locales/en/trends.json (now {}). The developer chooses the keys; the test reads the VALUES (a placeholder {{x}} counts as <x>) and asks that each sentence of the
// contract is one of them, so the words cannot drift from the design and no number or name is typed into a string.
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { chartConfig } from '../src/insights/chart.ts';
import { personLine, rowTexts, summaryLine } from '../src/insights/point-text.ts';

describe('STORY-026 AC-8 the summary line is the chart\'s description', () => {
  const base = { markerName: 'LDL cholesterol', count: 6, latest: '142', unit: 'mg/dL', statusWord: 'High' };
  it('STORY-026 AC-8 with two or more people to choose from it starts with the name (whose chart it is)', () => {
    expect(summaryLine({ ...base, personName: 'Ravi' })).toBe('Ravi, LDL cholesterol: 6 results, latest 142 mg/dL, High');
  });
  it('STORY-026 AC-8 with one person there is no name', () => {
    expect(summaryLine({ ...base, personName: null })).toBe('LDL cholesterol: 6 results, latest 142 mg/dL, High');
  });
  it('STORY-026 AC-8 one result is "1 result", never "1 results"', () => {
    expect(summaryLine({ ...base, personName: null, count: 1 })).toBe('LDL cholesterol: 1 result, latest 142 mg/dL, High');
  });
  it('STORY-026 AC-8 the status word is whatever RangeStatus says (Low, In range, No range on report)', () => {
    expect(summaryLine({ ...base, personName: null, statusWord: 'No range on report' }).endsWith(', No range on report')).toBe(true);
  });
  it('STORY-027 AC-1 the summary has no interpretation words (contract: no improving or worse anywhere)', () => {
    expect(summaryLine({ ...base, personName: 'Ravi' })).not.toMatch(/improv|worse|better|normal for|danger/i);
  });
});

describe('STORY-026 TC-8 the person line', () => {
  it('STORY-026 "For Ravi", and "For Asha (you)" for your own person', () => {
    expect(personLine({ name: 'Ravi', isYou: false })).toBe('For Ravi');
    expect(personLine({ name: 'Asha', isYou: true })).toBe('For Asha (you)');
  });
});

describe('STORY-026 the words of a Trends list row', () => {
  it('STORY-026 count, latest value and last date are three separate texts', () => {
    expect(rowTexts({ count: 6, latest: '142', unit: 'mg/dL', lastDate: '2026-06-14' })).toEqual({ count: '6 results', latest: '142 mg/dL', last: 'Last: 14 Jun 2026' });
  });
  it('STORY-026 one result is "1 result"', () => {
    expect(rowTexts({ count: 1, latest: '5.2', unit: '%', lastDate: '2020-01-02' }).count).toBe('1 result');
  });
});

const values = (o: unknown, out: string[] = []): string[] => {
  if (typeof o === 'string') out.push(o); else if (o && typeof o === 'object') for (const v of Object.values(o)) values(v, out);
  return out;
};
const norm = (s: string) => s.replace(/\{\{[^}]+\}\}/g, '#').replace(/<[a-z ]+>/g, '#').replace(/\s+/g, ' ').trim();
const trends = values(JSON.parse(readFileSync(resolve(import.meta.dirname, '../../i18n/locales/en/trends.json'), 'utf8'))).map(norm);
const dir = resolve(import.meta.dirname, '../../i18n/locales/en');
/** every English catalogue: a shared word lives once (key rule N5), wherever it already is */
const everywhere = readdirSync(dir).filter((f) => f.endsWith('.json')).flatMap((f) => values(JSON.parse(readFileSync(resolve(dir, f), 'utf8'))).map(norm));
const has = (...hay: string[][]) => (want: string) => hay.some((h) => h.includes(norm(want)));

describe('STORY-026 the English catalogue holds the contract\'s words (docs/design/contracts/S5-B7.md)', () => {
  const inTrends = has(trends);
  it.each([
    'Trends', 'Loading results...', 'Needs a connection', 'Find a test', 'Cholesterol', 'Sugar', 'Thyroid', 'Kidney', 'Tests with results',
    '<n> values from your reports are waiting to be checked.', 'Check them', 'Waiting for <name> to check them.', '<n> values are still waiting to be checked.',
    'Your reports are saved. The app has not read any values from them.', 'More tests',
    'For <name>', 'For <name> (you)', 'Earlier', 'Later', 'Add a test', 'Open its chart', 'Point details', 'Close', 'See on report', 'Unverified', 'Source deleted',
    'Source deleted. The report is gone; this value stays.', 'Different unit', 'Add',
    '<test> uses a different unit and cannot be drawn on this chart. Open it on its own.',
    'No results for <test> yet', 'No results',
    'Circle: in range', 'Triangle up: High', 'Triangle down: Low', 'Diamond: No range on report', 'Hollow: Unverified', 'Broken link: Source deleted',
    'Range on report changed on <date>', 'Reported as <value> <unit>', 'Printed: <range>',
    '<n> more values are waiting to be checked.', '<n> values for <test> are waiting to be checked.',
  ])('STORY-026 trends.json has "%s"', (want) => {
    // shared words may already live in another catalogue file (key rule N5: one key for a shared word)
    expect(has(everywhere)(want), `"${want}" is in no English catalogue value`).toBe(true);
  });
  it('STORY-026 the contract\'s "Show as list" is the one word for the alternative: "Show as list" or "Show as table", never both (plan D2)', () => {
    const list = inTrends('Show as list'); const table = inTrends('Show as table');
    expect(list !== table, 'exactly one of "Show as list" and "Show as table"').toBe(true);
  });
  it('STORY-027 AC-7 the limit message has the number as a placeholder, not typed: changing the config changes the text', () => {
    const limit = trends.find((v) => /^You can show up to # tests? on one chart$/.test(v));
    expect(limit, 'a value like "You can show up to {{max}} tests on one chart"').toBeDefined();
    // the configured number is the one the UI will fill in (provisional 4 by the team lead, 21 Dec 2026)
    expect(Number.isInteger(chartConfig.maxSeries) && chartConfig.maxSeries >= 2).toBe(true);
  });
  it('STORY-026 no literal 4 or 8 is written into any trends sentence about the limit', () => {
    for (const v of trends.filter((s) => /up to/.test(s))) expect(v, v).not.toMatch(/\b[0-9]+\b/);
  });
  it('STORY-026 no value of trends.json is an interpretation ("improving", "worse", "normal for your age")', () => {
    for (const v of trends) expect(v, v).not.toMatch(/improv|worse|better|normal for|danger/i);
  });
});
