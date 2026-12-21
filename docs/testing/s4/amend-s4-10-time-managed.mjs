#!/usr/bin/env node
// Amendment to PROTECTED S4-10 tests (qa-lead, 21 Dec 2026), two re-pins to the app's own text, no literal sentences:
// 1. Time of day (compliance: cancelling closes at the exact request time on day 7): the keep-until date is shown with the time, "27 Dec 2026, 10:00 am". The cases for "You can change your mind until ..." and
//    "You can keep it until ..." (web and mobile) now build the date with the app's helper `formatDateTime` (@fhr/i18n) from the server time, and also require that a time of day is on the screen.
// 2. The "managed" step reads its sentence from the catalogue keys managed_one and managed_other (`del.managed` with a count), in the web and mobile screen tests and in e2e/web/STORY-088-delete-account.spec.ts.
// The "date only" lines (deleted by, fully deleted by) are unchanged. Checked against feat/s4-10-delete-account at 9fca2db: web 24 of 24, mobile 24 of 24.
//
//   node docs/testing/s4/amend-s4-10-time-managed.mjs --check
//   node docs/testing/s4/amend-s4-10-time-managed.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const TIME = "expect(html).toMatch(/\\b\\d{1,2}:\\d{2}\\s?(am|pm)\\b/i); // the time of day is shown: the last moment to keep the account is an exact time";
const unit = [
  ["import { createI18n } from '@fhr/i18n';", "import { createI18n, formatDateTime } from '@fhr/i18n';", 1],
  ["expectText(html, cat('del.untilDate', { date: '27 Dec 2026' }));", `expectText(html, cat('del.untilDate', { date: formatDateTime(result.cancelUntil) }));\n    ${TIME}`, 1],
  ["expectText(html, cat('del.pendingKeepUntil', { date: '27 Dec 2026' }));", `expectText(html, cat('del.pendingKeepUntil', { date: formatDateTime(S.cancelUntil) }));\n    ${TIME}`, 1],
  ["expectText(html, cat('del.pendingKeepUntil', { date: '7 Feb 2027' }));", "expectText(html, cat('del.pendingKeepUntil', { date: formatDateTime('2027-02-07T10:00:00.000Z') }));", 1],
  ["expect(two).toContain('You look after 2 people in this family. Hand each one over or withdraw their consent first.');", "expectText(two, cat('del.managed', { count: 2 })); // the sentence of the catalogue (managed_other); it carries the number\n    expect(cat('del.managed', { count: 2 })).toContain('2');", 1],
  ["expect(screen('managed', { count: 1 })).toContain('You look after 1 person in this family.');", "expectText(screen('managed', { count: 1 }), cat('del.managed', { count: 1 })); // managed_one", 1],
];
const e2eOld = "await expect(page.getByTestId('delete-managed')).toHaveText('You look after 2 people in this family. Hand each one over or withdraw their consent first.');";
const e2eNew = "await expect(page.getByTestId('delete-managed')).toHaveText((JSON.parse(readFileSync(resolve(import.meta.dirname, '../../packages/i18n/locales/en/delete.json'), 'utf8')) as { del: { managed_other: string } }).del.managed_other.replace('{{count}}', '2'));";
const jobs = [
  { file: 'apps/web/test/STORY-088.delete-account-screen.test.tsx', edits: unit },
  { file: 'apps/mobile/test/STORY-088.delete-account-screen.test.tsx', edits: unit },
  { file: 'e2e/web/STORY-088-delete-account.spec.ts', edits: [[e2eOld, e2eNew, 1]] },
];
const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old, , n] of j.edits) { const found = text.split(old).length - 1; if (found !== n) problems.push(`${j.file}: expected ${n} of the old text, found ${found}: ${old.slice(0, 60)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found as often as expected\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
