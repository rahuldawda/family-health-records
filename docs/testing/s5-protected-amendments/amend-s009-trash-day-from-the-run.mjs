#!/usr/bin/env node
// Amendment for STORY-009 (web AC-4, Android AC-3): test data only; the sentence that is expected stays the same, its date comes from the day of the run.
// The report was moved to the Trash on a fixed day, 13 Dec 2026, and the tests expect "It is deleted permanently on 12 Jan 2027". From 13 Jan 2027 that day is past, the app (rightly) leaves the date out, and both tests would
// go red by themselves. Now the report goes to the Trash five days before the run, at 10:00 UTC (the same day in India), and the expected day is 30 days after that.
//
//   node docs/testing/s5-protected-amendments/amend-s009-trash-day-from-the-run.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s009-trash-day-from-the-run.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const DAYS = `/** STORY-009: a report moved to the Trash five days before the run, at 10:00 UTC (the same day in India), and the day it is deleted for good: 30 days later. Both are 'YYYY-MM-DD'. */
export function trashDays(now: number = Date.now()): { moved: string; gone: string } {
  const day = (n: number) => new Date(now + n * 86_400_000).toISOString().slice(0, 10);
  return { moved: day(-5), gone: day(25) };
}
`;
const EDITS = [
  ['e2e/support/seed-duplicates.ts', 'moves that person\'s documents to the Trash at a fixed moment (13 Dec 2026, 10:00 UTC) and prints TRASH_RE (deleted permanently on 12 Jan 2027).', 'moves that person\'s documents to the Trash as of five days ago, 10:00 UTC, and prints TRASH_RE (deleted permanently on the day 30 days after that).'],
  ['e2e/support/seed-duplicates.ts', "const uuid = (s: string): string => {", `${DAYS}const uuid = (s: string): string => {`],
  ['e2e/support/seed-duplicates.ts', "    await db.exec(`update public.documents set deleted_at = '2026-12-13T10:00:00+00', deleted_by", "    const days = trashDays();\n    await db.exec(`update public.documents set deleted_at = '${days.moved}T10:00:00+00', deleted_by"],
  ['e2e/support/seed-duplicates.ts', "date: '12 Jan 2027' })", 'date: dMonY(days.gone) })'],
  ['e2e/web/STORY-009-duplicate-file.spec.ts', "import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';\n", "import { trashDays } from '../support/seed-duplicates.ts';\nimport { db, expectNoAxeViolations, requireEnv } from './support/app.ts';\n"],
  ['e2e/web/STORY-009-duplicate-file.spec.ts', "    await db().exec(`update public.documents set deleted_at = '2026-12-13T10:00:00+00', deleted_by", "    const days = trashDays();\n    await db().exec(`update public.documents set deleted_at = '${days.moved}T10:00:00+00', deleted_by"],
  ['e2e/web/STORY-009-duplicate-file.spec.ts', "T.trash(PARENT, '12 Jan 2027')", 'T.trash(PARENT, dMonY(days.gone))'],
];

const texts = new Map();
const read = (f) => { if (!texts.has(f)) texts.set(f, readFileSync(resolve(root, f), 'utf8')); return texts.get(f); };
if (read(EDITS[0][0]).includes('export function trashDays(')) { process.stdout.write('already applied\n'); process.exit(0); }
for (const [file, from, to] of EDITS) {
  const found = read(file).split(from).length - 1;
  if (found !== 1) { process.stderr.write(`${file}: expected once, found ${found} times: ${from.slice(0, 80)}\n`); process.exit(1); }
  texts.set(file, read(file).replace(from, () => to));
}
for (const [f, text] of texts) { if (!check) writeFileSync(resolve(root, f), text); process.stdout.write(`${check ? 'would change' : 'changed'} ${f}\n`); }
