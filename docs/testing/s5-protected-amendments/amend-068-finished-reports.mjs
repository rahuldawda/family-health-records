#!/usr/bin/env node
// Amendment to ONE PROTECTED test (STORY-068 web), test data only, no changed assertion. The column default of `documents.status` is 'uploading', so the seed's "reports" were uploads that
// never finished; the app no longer counts those as reports (STORY-025 AC-5). The seed now says 'ready', which is what a saved report is.
// Apply together with that product change (it passes with or without it).
//
//   node docs/testing/s5-protected-amendments/amend-068-finished-reports.mjs --check
//   node docs/testing/s5-protected-amendments/amend-068-finished-reports.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/web/STORY-068-leave-group.spec.ts';
const edits = [
  ['mime_type, size_bytes) values (', 'mime_type, size_bytes, status) values ('],
  ["'application/pdf', 100);", "'application/pdf', 100, 'ready');"],
];
let text = readFileSync(resolve(root, file), 'utf8');
const problems = [];
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) problems.push(`${file}: expected 1 of ${JSON.stringify(from)}, found ${n}`);
  else text = text.replace(from, () => to);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
