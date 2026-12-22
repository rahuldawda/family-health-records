#!/usr/bin/env node
// Fix of ONE PROTECTED e2e helper (team lead, S5-A10, 22 Dec 2026), test data only, no change of intent: e2e/web/support/export-world.ts seeds a live value
// without page_no, which the S5-A10 TL-4 check `lab_values_source_required` now refuses (a value names its page unless its source was deleted).
// The live value gets page_no 1; the source-deleted value keeps no page, as the purge leaves it. Every assertion of the export specs is untouched.
//
//   node docs/testing/s5-protected-amendments/amend-a10-export-world-page.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a10-export-world-page.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/support/export-world.ts';
const edits = [
  ["insert into public.lab_values (profile_id, document_id, raw_text, marker_code,", "insert into public.lab_values (profile_id, document_id, page_no, raw_text, marker_code,"],
  ["('${own.profileId}', '${own.id}', 'Synthetic LDL 128 mg/dL',", "('${own.profileId}', '${own.id}', 1, 'Synthetic LDL 128 mg/dL',"],
  ["('${trashed.profileId}', '${trashed.id}', 'Synthetic kept value 92 mg/dL',", "('${trashed.profileId}', '${trashed.id}', null, 'Synthetic kept value 92 mg/dL',"],
];
let text = readFileSync(resolve(root, file), 'utf8');
for (const [old] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 60)}\nNothing was changed.\n`); process.exit(1); }
}
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [old, neu] of edits) text = text.replace(old, () => neu);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
