// Golden support for S5-A8 (qa-lead, new file: harness.ts is protected and is used, not changed). The positioned text of each page as the PDF engine reports it, and the page text exactly as the product
// makes it from that (`pageTextsOf` of packages/core: lines, items grouped by height, one function for web and Android), the field comparison rules, and the accuracy floors of golden.config.json for the type and the metadata suggesters.
// Synthetic fixtures only (fixtures/reports); no path or variable of the private folder anywhere in the golden tests of STORY-008 and STORY-011 (security 2.9).
import { readFileSync } from 'node:fs';
import { pageTextsOf } from '../../src/extraction/metadata.ts';
import type { PositionedText } from '../../src/extraction/parse.ts';
import { digitalFixtures, textLayer, ws, type Fixture } from './harness.ts';

export interface TextRun { fx: Fixture; pages: PositionedText[]; texts: string[]; text: string }
let cache: Promise<TextRun[]> | null = null;
/** Every digital fixture with its positioned text and its page texts, read once per test file. */
export function textRuns(): Promise<TextRun[]> {
  cache ??= (async () => {
    const runs: TextRun[] = [];
    for (const fx of digitalFixtures()) { const pages = await textLayer(fx); const texts = pageTextsOf(pages); runs.push({ fx, pages, texts, text: texts.join('\n') }); }
    return runs;
  })();
  return cache;
}

// ---------- the allowed people of the golden run: the synthetic patients of the fixtures, and one more
export const POOL = [{ id: 'profile-a', name: 'Test Patient A' }, { id: 'profile-b', name: 'Test Patient B' }, { id: 'profile-o', name: 'Olive Owner' }];
export const POOL_IDS = POOL.map((p) => p.id);
export const poolIdOf = (patientName: string): string | null => POOL.find((p) => p.name.toLowerCase() === ws(patientName).toLowerCase())?.id ?? null;
/** the date the golden run treats as today: after every fixture date, so a "future date" rule never hides a fixture's date */
export const GOLDEN_TODAY = '2026-12-22';

// ---------- comparing a suggestion with the expected value
const TITLES = /^(?:mr|mrs|ms|miss|dr|shri|smt)\.?\s+/i;
const plain = (s: string | null | undefined): string => ws(s).toLowerCase();
export const norm = {
  date: (s: string | null | undefined): string => ws(s),
  patient: (s: string | null | undefined): string => plain(ws(s).replace(TITLES, '')),
  lab: (s: string | null | undefined): string => plain(s),
  doctor: (s: string | null | undefined): string => { const v = plain(s).replace(/\./g, ''); return v === 'n/a' ? '' : v.replace(/^dr\s+/, ''); },
};
export type Field = 'date' | 'patient' | 'lab' | 'doctor';
export interface Score { n: number; predicted: number; correct: number; expected: number; misses: string[] }
/** Precision (correct of the non-empty) and recall (correct of the expected) over fixtures. A miss is "<fixture id> <field> <wrong|missing>": never a value. */
export function score(field: Field, rows: Array<{ id: string; expected: string; predicted: string }>): Score {
  const s: Score = { n: rows.length, predicted: 0, correct: 0, expected: 0, misses: [] };
  for (const r of rows) {
    const e = norm[field](r.expected); const p = norm[field](r.predicted);
    if (e !== '') s.expected++;
    if (p !== '') s.predicted++;
    if (p !== '' && p === e) s.correct++;
    else if (p !== '') s.misses.push(`${r.id.slice(0, 4)} ${field} wrong`);
    else if (e !== '') s.misses.push(`${r.id.slice(0, 4)} ${field} missing`);
  }
  return s;
}
export const precision = (s: Score): number => (s.predicted === 0 ? 1 : s.correct / s.predicted);
export const recall = (s: Score): number => (s.expected === 0 ? 1 : s.correct / s.expected);

// ---------- floors (the qa-lead's minimums; `targets` are set by the developer from the first run and may only be raised)
export type Metric = 'typeAccuracy' | 'dateP' | 'dateR' | 'patientP' | 'patientR' | 'labP' | 'labR' | 'doctorP' | 'doctorR';
interface Cfg { floors: Record<string, number>; targets: Record<string, number | null | undefined> }
const cfg = (): Cfg => JSON.parse(readFileSync(new URL('./golden.config.json', import.meta.url), 'utf8')) as Cfg;
/** The target of a metric: the configured one, never below the floor. A floor that is missing from the config is a failure, not a pass. */
export function targetOf(m: Metric): number {
  const c = cfg();
  const floor = c.floors[m];
  if (typeof floor !== 'number') throw new Error(`golden.config.json has no floor for ${m}`);
  return Math.max(floor, c.targets[m] ?? 0);
}
