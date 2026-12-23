#!/usr/bin/env node
// Amendment to ONE PROTECTED e2e spec (team lead, fast path: a wait only, no change of intent, 22 Dec 2026).
// "STORY-058 no flash of the wrong person" reloads right after pickPerson, which only waits for the button text. On a slow CI
// server the reload can come before set_my_person_choice is stored, so the reloaded page rightly shows the own person and the
// test fails (PR #105, job 157697539004; it passed 5 of 5 and 105 of 105 locally). The test now waits for that save to answer
// before reloading. The two assertions are unchanged.
//
//   node docs/testing/s5-protected-amendments/amend-058-wait-choice-saved.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-wait-choice-saved.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-058-whose-reports.spec.ts';
const old = [
  "  await openSheet(page);",
  "  await pickPerson(page, X, NAMES.X);",
  "  const history = await recordButtonTexts(page);",
  "  await page.reload();",
].join('\n');
const neu = [
  "  await openSheet(page);",
  "  const saved = page.waitForResponse((r) => r.url().includes('/rest/v1/rpc/set_my_person_choice') && r.request().method() === 'POST');",
  "  await pickPerson(page, X, NAMES.X);",
  "  expect((await saved).ok(), 'the choice is stored before the reload').toBe(true);",
  "  const history = await recordButtonTexts(page);",
  "  await page.reload();",
].join('\n');

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
