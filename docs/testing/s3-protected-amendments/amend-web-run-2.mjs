#!/usr/bin/env node
// Web e2e run 2 amendment to the PROTECTED family helper (web-qa, 20 Dec 2026). PR #13 run 50602616290, shard 2: 3 failures, all the soft check "plain ASCII words
// on SI-8 under en-XA" in the slice 3 a11y matrix, listing "http", "join" and random token fragments: the invite link is data, not a catalogue string.
// The check stays strict for everything else. Apply after amend-web-run-1.mjs (it edits the same helper, a different line).
//
//   node docs/testing/s3-protected-amendments/amend-web-run-2.mjs --check          # the old text must occur exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend-web-run-2.mjs                  # apply (the team lead lifts the protection first and restores it afterwards)
//   node ... --root <dir>                                                          # apply to another checkout, for trying it
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

// Each edit: the file, why, the exact old text (must occur once) and the new text.
const edits = [
 {
  "file": "e2e/web/support/family.ts",
  "note": "plain-English check: the invite link (URL and token) is data; strip it before splitting",
  "old": "  for (const a of allow) text = text.replaceAll(a, ' ');\n  // dates are data",
  "new": "  // the invite link on SI-8 is data too: a URL and a random token, not a catalogue string (everything else stays strict)\n  for (const link of await page.getByTestId('invite-link').allInnerTexts()) if (link.trim() !== '') text = text.replaceAll(link.trim(), ' ');\n  text = text.replace(/\\bhttps?:\\/\\/\\S+/g, ' ');\n  for (const a of allow) text = text.replaceAll(a, ' ');\n  // dates are data"
 }
];

let failed = false;
const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
const results = [];
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${file}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))} (${e.note})\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  results.push([file, text, list.length]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text, n] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file} (${n} change${n > 1 ? 's' : ''})\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'All old texts found exactly once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
