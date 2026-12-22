#!/usr/bin/env node
// Scoping amendment for S5-B5 (STORY-090), qa-lead, 21 Dec 2026, for the team lead to apply on the fast path, AFTER amend-090-harness-acknowledges-disclaimer.mjs (test data only; no assertion changes).
// Why: the trigger that amend-090 put in `resetSql` (e2e/support/seed.ts) gives every new account a `disclaimer` record. The functions int tests reset through the same `resetSql`, and several count consent_records
// (STORY-067 AC3, STORY-086 AC8, STORY-088 AC12: one row too many). Their counts must not change, so the trigger is scoped to the browser and Maestro harness only.
// How: `resetSql` installs the trigger only when the environment variable E2E_ACK_DISCLAIMER is "1", and otherwise drops it (so a database that a browser run left behind is clean again for the int tests).
// The variable is set in exactly three places, all in the harness and none in an int test: apps/web/playwright.config.ts (every browser spec and its seeds), scripts/ci/maestro-seed.ts and e2e/support/seed-slice3.ts
// (every Maestro seed, including e2e/support/seed-disclaimer.ts and seed-person-choice.ts, which call seed-slice3.ts). The functions int tests import none of these, so they see the database as before.
//
//   node docs/testing/s5-protected-amendments/amend-090-harness-trigger-scope.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-harness-trigger-scope.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const SEED = 'e2e/support/seed.ts';
const PW = 'apps/web/playwright.config.ts';
const MAESTRO = 'scripts/ci/maestro-seed.ts';
const SLICE3 = 'e2e/support/seed-slice3.ts';

const SET = "process.env.E2E_ACK_DISCLAIMER = '1'; // STORY-090 harness: new accounts have read the current disclaimer (resetSql in e2e/support/seed.ts); the functions int tests do not set this\n";

const edits = [
  {
    file: SEED,
    old: '  -- The STORY-090 specs and seeds clear or avoid this themselves.\n  do $$ begin\n    if to_regclass(\'public.consent_text_versions\') is not null then',
    new: "  -- The STORY-090 specs and seeds clear or avoid this themselves.\n  -- Scoped: installed only when E2E_ACK_DISCLAIMER is '1' (the browser and Maestro harness set it); otherwise dropped, so the functions int tests, which count consent_records, see the database as before.\n  drop trigger if exists e2e_acknowledge_disclaimer on public.accounts;\n  do $$ begin\n    if ${process.env.E2E_ACK_DISCLAIMER === '1' ? 'true' : 'false'} and to_regclass('public.consent_text_versions') is not null then",
  },
  { file: PW, old: "const isCI = Boolean(process.env.CI);\n", new: `const isCI = Boolean(process.env.CI);\n${SET}` },
  { file: MAESTRO, old: "import { IDS, countsSql, psqlDb, randomToken, resetSql, seedFamilySql, seedInviteSql } from '../../e2e/support/seed.ts';\n", new: `import { IDS, countsSql, psqlDb, randomToken, resetSql, seedFamilySql, seedInviteSql } from '../../e2e/support/seed.ts';\n${SET}` },
  { file: SLICE3, old: "import { IDS, psqlDb, randomToken, resetSql, seedFamilySql, type Db } from './seed.ts';\n", new: `import { IDS, psqlDb, randomToken, resetSql, seedFamilySql, type Db } from './seed.ts';\n${SET}` },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
const bad = edits.filter((e) => texts.get(e.file).split(e.old).length - 1 !== 1);
if (bad.length) {
  for (const e of bad) process.stderr.write(`${e.file}: "${e.old.slice(0, 70).replace(/\n/g, ' ')}" is not found exactly once (is amend-090-harness-acknowledges-disclaimer.mjs applied?).\n`);
  process.stderr.write('Nothing was changed.\n');
  process.exit(1);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const [f, t] of texts) { writeFileSync(resolve(root, f), t); process.stdout.write(`amended ${f}\n`); }
