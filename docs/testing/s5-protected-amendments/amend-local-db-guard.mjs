#!/usr/bin/env node
// Amendment (ci; a safety guard, no assertion changes): the shared connectors of the test harness refuse a database or API that is not on this computer
// (e2e/support/local-only.ts; docs/CI.md, "Local databases only"). Also switches on the matching checks in scripts/ci/local-only.test.mjs.
//
//   node docs/testing/s5-protected-amendments/amend-local-db-guard.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-local-db-guard.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

/** [file, old text (once), new text] */
const EDITS = [
  ['e2e/support/seed.ts', "import { spawnSync } from 'node:child_process';\n", "import { spawnSync } from 'node:child_process';\nimport { assertLocalDatabase } from './local-only.ts';\n"],
  ['e2e/support/seed.ts', 'export function psqlDb(url: string): Db {\n', 'export function psqlDb(url: string): Db {\n  assertLocalDatabase(url); // every seeder and the specs connect here; resetSql empties the family tables\n'],
  ['e2e/support/flow.ts', "import { sendSetup } from './setup-retry.ts';\n", "import { assertLocalHttp } from './local-only.ts';\nimport { sendSetup } from './setup-retry.ts';\n"],
  [
    'e2e/support/flow.ts',
    "export const fn = (name: string, body: unknown, headers: Record<string, string> = {}) =>\n  fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers: { ...json, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });\n",
    "export const fn = (name: string, body: unknown, headers: Record<string, string> = {}) => {\n  assertLocalHttp(SUPABASE_URL);\n  return fetch(`${SUPABASE_URL}/functions/v1/${name}`, { method: 'POST', headers: { ...json, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });\n};\n",
  ],
  [
    'e2e/support/flow.ts',
    "export const signIn = (idTokenValue: string, nonce: string) =>\n  fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {\n    method: 'POST',\n    headers: { ...json, apikey: PUBLISHABLE_KEY },\n    body: JSON.stringify({ provider: 'google', id_token: idTokenValue, nonce }),\n  });\n",
    "export const signIn = (idTokenValue: string, nonce: string) => {\n  assertLocalHttp(SUPABASE_URL);\n  return fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {\n    method: 'POST',\n    headers: { ...json, apikey: PUBLISHABLE_KEY },\n    body: JSON.stringify({ provider: 'google', id_token: idTokenValue, nonce }),\n  });\n};\n",
  ],
  ['backend/supabase/functions/tests/helpers/flow.ts', "import type { Db } from '../../../../../e2e/support/seed.ts';\n", "import type { Db } from '../../../../../e2e/support/seed.ts';\nimport { assertLocalDatabase } from '../../../../../e2e/support/local-only.ts';\n"],
  ['backend/supabase/functions/tests/helpers/flow.ts', '  const client = new pg.Client({ connectionString: DB_URL });\n', '  assertLocalDatabase(DB_URL);\n  const client = new pg.Client({ connectionString: DB_URL });\n'],
  ['e2e/support/seed-review-data.ts', "import { fn, idToken, signIn } from './flow.ts';\n", "import { fn, idToken, signIn } from './flow.ts';\nimport { assertLocalHttp } from './local-only.ts';\n"],
  ['e2e/support/seed-review-data.ts', "  const put = await fetch(c.url, { method: 'PUT',", "  assertLocalHttp(c.url, 'the upload address');\n  const put = await fetch(c.url, { method: 'PUT',"],
  ['scripts/ci/local-only.test.mjs', 'const PROTECTED_CONNECTORS_GUARDED = false;\n', 'const PROTECTED_CONNECTORS_GUARDED = true;\n'],
];

const texts = new Map();
let changed = 0;
for (const [file, before, after] of EDITS) {
  const text = texts.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  texts.set(file, text);
  if (text.includes(after)) continue;
  const found = text.split(before).length - 1;
  if (found !== 1) {
    process.stderr.write(`${file}: expected the old text once, found it ${found} times\n`);
    process.exit(1);
  }
  texts.set(file, text.replace(before, () => after));
  changed++;
}
if (changed === 0) process.stdout.write('already applied\n');
else if (check) process.stdout.write(`would make ${changed} change(s) in ${texts.size} file(s)\n`);
else {
  for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
  process.stdout.write(`made ${changed} change(s)\n`);
}
