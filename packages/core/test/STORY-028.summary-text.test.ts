// STORY-028 AC-1, AC-2, AC-3, AC-7 and the edge "card read once" (S5-B8, core): the words of a card as plain strings. Pure. Plan: docs/testing/s5/S5-B8.md. Contract: docs/design/contracts/S5-B8.md section 1.
// Module under test (proposed by the qa-lead; tell the qa-lead before renaming): packages/core/src/insights/summary-text.ts
//   changeSentence(change: Card['change'], words?: SummaryWords): string | null      "Down 15 mg/dL since 14 Jun 2026" | "Up 12 mg/dL since 14 Jun 2026" | "Same as on 14 Jun 2026" | "First result" | null (no change line)
//   rangeLine(card: Card, words?: SummaryWords): string | null                         "Report range 150 to 199 mg/dL" | "Report range under 200 mg/dL" | "Report range above 40 mg/dL" | null when status is No range on report
//   cardLabel(card: Card, o: { name: string; words?: SummaryWords }): string            "<test> <value> <unit in words>, <status word>, report range <low> to <high>, <date>, <change sentence>" plus ", unverified" and ", source deleted"
//   SUMMARY_WORDS: SummaryWords                                                        the English words (the catalogue's `summary.*` and `status.*` strings give the same text on screen)
// Both apps show these strings (the unit tests of the components compare the page with them), so the words are written once.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSummary, type Card } from '../src/insights/summary.ts';
import { cardLabel, changeSentence, rangeLine, SUMMARY_WORDS } from '../src/insights/summary-text.ts';
import { config, fine, high, low, noRange, val } from './helpers/summary-rows.ts';

const card = (rows: Parameters<typeof buildSummary>[0], code = 'LDL_C'): Card => { const s = buildSummary(rows, config); return [...s.out, ...s.outRest, ...s.latest, ...s.latestRest].find((c) => c.code === code)!; };
const BANNED = /\b(better|worse|improv\w*|normal for you|good|bad|healthy|unhealthy|worrying|concern\w*|should|improved|deteriorat\w*|recover\w*)\b/i;

describe('STORY-028 AC-2 the change sentence', () => {
  it('STORY-028 AC-2 latest 130 and previous 145 mg/dL reads "Down 15 mg/dL since 14 Jun 2026"', () => {
    expect(changeSentence({ kind: 'down', amount: '15', unit: 'mg/dL', since: '2026-06-14' })).toBe('Down 15 mg/dL since 14 Jun 2026');
  });
  it('STORY-028 AC-2 up reads "Up 12 mg/dL since 14 Jun 2026"; same reads "Same as on 14 Jun 2026"', () => {
    expect(changeSentence({ kind: 'up', amount: '12', unit: 'mg/dL', since: '2026-06-14' })).toBe('Up 12 mg/dL since 14 Jun 2026');
    expect(changeSentence({ kind: 'same', since: '2026-06-14' })).toBe('Same as on 14 Jun 2026');
  });
  it('STORY-028 AC-3 a single value reads "First result" and carries no amount', () => {
    expect(changeSentence({ kind: 'first' })).toBe('First result');
  });
  it('STORY-028 AC-2 no common unit gives no sentence at all (null), not an apology', () => {
    expect(changeSentence(null)).toBeNull();
  });
  it('STORY-028 AC-2 the date is the previous value\'s date of report, day without a leading zero, month in three letters', () => {
    expect(changeSentence({ kind: 'down', amount: '1', unit: 'mg/dL', since: '2026-01-05' })).toBe('Down 1 mg/dL since 5 Jan 2026');
    expect(changeSentence({ kind: 'up', amount: '0.3', unit: '%', since: '2025-12-31' })).toBe('Up 0.3 % since 31 Dec 2025');
  });
  it('STORY-028 AC-2 no interpretation: none of better, worse, improving, normal for you, good, bad is in any sentence, any word of the table, or any summary.* catalogue string', () => {
    const sentences = [
      changeSentence({ kind: 'down', amount: '15', unit: 'mg/dL', since: '2026-06-14' }), changeSentence({ kind: 'up', amount: '12', unit: 'mg/dL', since: '2026-06-14' }),
      changeSentence({ kind: 'same', since: '2026-06-14' }), changeSentence({ kind: 'first' }),
    ];
    for (const s of sentences) expect(s, String(s)).not.toMatch(BANNED);
    for (const [k, v] of Object.entries(SUMMARY_WORDS)) expect(String(v), k).not.toMatch(BANNED);
    const cat = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../i18n/locales/en/summary.json'), 'utf8')) as Record<string, unknown>;
    const flat = (o: unknown, p = ''): Array<[string, string]> => (typeof o === 'string' ? [[p, o]] : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k)) : []);
    const strings = flat(cat);
    expect(strings.length, 'the summary catalogue is filled').toBeGreaterThan(10);
    for (const [k, v] of strings) expect(v, k).not.toMatch(BANNED);
  });
});

describe('STORY-028 AC-1 the range line', () => {
  it('STORY-028 AC-1 a band with both bounds reads "Report range 150 to 199 mg/dL"', () => {
    const c = card([val('LDL_C', '170', '2026-01-01', { flag: null, ref_low: 150, ref_high: 199, ref_range_text: '150 - 199' })]);
    expect(rangeLine(c)).toBe('Report range 150 to 199 mg/dL');
  });
  it('STORY-028 AC-1 an upper bound only reads "Report range under 200 mg/dL"; a lower bound only reads "Report range above 40 mg/dL"', () => {
    expect(rangeLine(card([val('LDL_C', '230', '2026-01-01', { flag: 'H', ref_low: null, ref_high: 200, ref_range_text: '< 200' })]))).toBe('Report range under 200 mg/dL');
    expect(rangeLine(card([val('HDL_C', '30', '2026-01-01', { flag: 'L', ref_low: 40, ref_high: null, ref_range_text: '> 40' })], 'HDL_C'))).toBe('Report range above 40 mg/dL');
  });
  it('STORY-028 AC-1 No range on report: no line at all (the status word says it), never an invented range', () => {
    expect(rangeLine(card([noRange('LDL_C', '120', '2026-01-01')]))).toBeNull();
  });
});

describe('STORY-028 the card label is read once, with the unit in words', () => {
  const name = 'LDL cholesterol';
  it('STORY-028 the label is "<test> <value> <unit in words>, <status word>, report range <low> to <high>, <date>, <change sentence>"', () => {
    const rows = [val('LDL_C', '145', '2026-01-10', { flag: 'H', ref_low: null, ref_high: 100, ref_range_text: '< 100' }), val('LDL_C', '130', '2026-06-14', { flag: 'H', ref_low: 50, ref_high: 100, ref_range_text: '50 - 100' })];
    expect(cardLabel(card(rows), { name })).toBe('LDL cholesterol 130 milligrams per decilitre, High, report range 50 to 100, 14 Jun 2026, Down 15 mg/dL since 10 Jan 2026');
  });
  it('STORY-028 AC-3 a first result ends with "First result"; no change (null) leaves the part out', () => {
    expect(cardLabel(card([val('LDL_C', '130', '2026-06-14', { flag: 'H', ref_low: 50, ref_high: 100, ref_range_text: '50 - 100' })]), { name })).toBe('LDL cholesterol 130 milligrams per decilitre, High, report range 50 to 100, 14 Jun 2026, First result');
    const c: Card = { ...card([val('LDL_C', '130', '2026-06-14')]), change: null };
    expect(cardLabel(c, { name })).not.toMatch(/First result|Down|Up|Same/);
    expect(cardLabel(c, { name })).not.toMatch(/,\s*$/);
  });
  it('STORY-028 AC-7 ", unverified" and ", source deleted" are added when true, in that order, and not otherwise', () => {
    const base = card([val('LDL_C', '130', '2026-06-14', { flag: 'H', ref_low: 50, ref_high: 100, ref_range_text: '50 - 100' })]);
    expect(cardLabel(base, { name })).not.toMatch(/unverified|source deleted/);
    expect(cardLabel({ ...base, unverified: true }, { name })).toMatch(/, unverified$/);
    expect(cardLabel({ ...base, sourceDeleted: true }, { name })).toMatch(/, source deleted$/);
    expect(cardLabel({ ...base, unverified: true, sourceDeleted: true }, { name })).toMatch(/, unverified, source deleted$/);
  });
  it('STORY-028 a converted value says what the card shows (the display unit, in words), not the report\'s unit', () => {
    const c = card([val('LDL_C', '130', '2026-06-14', { flag: 'H' })]);
    expect(cardLabel(c, { name })).toContain('milligrams per decilitre');
    expect(cardLabel(c, { name })).not.toContain('mg/dL,');
  });
  it('STORY-028 status words come from the report: In range and No range on report', () => {
    expect(cardLabel(card([fine('LDL_C', '90', '2026-06-14')]), { name })).toContain(', In range, ');
    expect(cardLabel(card([noRange('LDL_C', '90', '2026-06-14')]), { name })).toContain(', No range on report, ');
    expect(cardLabel(card([low('LDL_C', '90', '2026-06-14')]), { name })).toContain(', Low, ');
    expect(cardLabel(card([high('LDL_C', '90', '2026-06-14')]), { name })).toContain(', High, ');
  });
});
