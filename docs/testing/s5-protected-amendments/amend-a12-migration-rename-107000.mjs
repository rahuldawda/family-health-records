#!/usr/bin/env node
// Change to TWO PROTECTED pgTAP files (S5-A12): COMMENTS ONLY. The A12 migration was renamed from 20261222098000 to 20261222107000 (it now goes after 097000 and 105000/106100-106300).
// No statement and no assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-a12-migration-rename-107000.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-migration-rename-107000.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  { file: 'backend/supabase/tests/STORY-013_auto_accept_server.test.sql', old: "-- only a lab report's values stay accepted (20261222098000)\n", neu: "-- only a lab report's values stay accepted (20261222107000)\n" },
  { file: 'backend/supabase/tests/STORY-108_value_insert_checks.test.sql', old: '(migration 20261222098000)', neu: '(migration 20261222107000)' },
];

const texts = edits.map((e) => ({ ...e, text: readFileSync(resolve(root, e.file), 'utf8') }));
let bad = false;
for (const e of texts) {
  const n = e.text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: the old text occurs ${n} times, not once\n`); bad = true; }
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write('ok: 2 old texts found exactly once\n'); process.exit(0); }
for (const e of texts) { writeFileSync(resolve(root, e.file), e.text.replace(e.old, () => e.neu)); process.stdout.write(`amended ${e.file}\n`); }
