#!/usr/bin/env node
// Fix of ONE PROTECTED test SET-UP helper (24 Dec 2026; job 159451819549, PR #176, Firefox): `uploadStored` in e2e/support/seed-review-data.ts was missed by
// amend-setup-worker-retired.mjs. Its two requests now go through `sendSetup` (e2e/support/setup-retry.ts), which repeats a request once when, and only when,
// the runtime answered without running our function (`WorkerAlreadyRetired`), and annotates it `fhr-flake`. No assertion changes: both status checks stay.
//
//   node docs/testing/s5-protected-amendments/amend-setup-retry-review-data.mjs --check
//   node docs/testing/s5-protected-amendments/amend-setup-retry-review-data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const path = resolve(import.meta.dirname, '../../..', 'e2e/support/seed-review-data.ts');
const wrap = (name, call) => [`await ${call};`, `await sendSetup('${name}', () => ${call});`];
const line = "import { IDS, randomToken, type Db } from './seed.ts';\n";
const edits = [
  [line, `${line}import { sendSetup } from './setup-retry.ts';\n`],
  wrap('create-upload', "fn('create-upload', { profile_id: profileId, size: bytes.length, sha256: sha(bytes), source_sha256: sha(bytes), mime: 'application/pdf' }, auth)"),
  wrap('complete-upload', "fn('complete-upload', { document_id: c.document_id }, auth)"),
];

let text = readFileSync(path, 'utf8');
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`expected the old text exactly once, found ${n}: ${from.slice(0, 60)}\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (process.argv.includes('--check')) { process.stdout.write(`ok: ${edits.length} old texts, each found exactly once\n`); process.exit(0); }
writeFileSync(path, text);
process.stdout.write('amended e2e/support/seed-review-data.ts\n');
