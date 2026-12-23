#!/usr/bin/env node
// Amendment to ONE PROTECTED helper (qa-lead, 22 Dec 2026, test data, fast path): e2e/support/reports-seed.ts inserts live lab values without a page. S5-A10's constraint
// `lab_values_source_required` (a value names its page unless its source was deleted) rejects them, so every STORY-025 and STORY-057 seed failed in CI. Live values now get page_no 1.
// No seeded value has a deleted source, so no source_deleted row is needed; nothing else changes.
//   node docs/testing/s5-protected-amendments/amend-b9-seed-page-no.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-seed-page-no.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const F = 'e2e/support/reports-seed.ts';
const edits = [
  [F, 'insert into public.lab_values (id, document_id, profile_id, raw_text,', 'insert into public.lab_values (id, document_id, profile_id, page_no, raw_text,'],
  [F, "'${id}', ${r.profile}, 'Synthetic value',", "'${id}', ${r.profile}, 1, 'Synthetic value',"],
];
const text = readFileSync(resolve(root, F), 'utf8');
const problems = edits.filter(([, old]) => text.split(old).length - 1 !== 1).map(([f, old]) => `${f}: expected the old text exactly once: ${old}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
let out = text;
for (const [, old, neu] of edits) out = out.replace(old, () => neu);
writeFileSync(resolve(root, F), out);
process.stdout.write(`amended ${F}\n`);
