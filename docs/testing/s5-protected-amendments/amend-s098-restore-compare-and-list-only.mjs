#!/usr/bin/env node
// Amendment to TWO PROTECTED files of STORY-098 (devops-release, 23 Dec 2026). CHANGED ASSERTIONS: needs the qa-lead (not fast path).
// Why, decided by the team lead before the first real backup run:
//  - AC6 failed a restore when any table was empty, and a new family has empty tables. It now compares the public tables and
//    their row counts (and those of auth.users and auth.identities) with the source (same exported snapshot), and after FAIL names the tables that differ (names only).
//  - AC7 read the first bytes of the stored dump, which needs a key that can read; the job's key must be list-only. It now
//    judges name, date and size from the listing. That only age output is uploaded stays in backup.sh and its tests.
// The new files are in ./files/ as they will be, so that they can be reviewed with a diff against the current ones.
//   node docs/testing/s5-protected-amendments/amend-s098-restore-compare-and-list-only.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s098-restore-compare-and-list-only.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const FILES = [
  ['ops/test/STORY-098.restore-test.test.ts', 'files/STORY-098.restore-test.test.ts.new', 'e2a3b6c0badaf4a550191a50cd61ff59eec8d18620d45a33689eb0f0da808fef'],
  ['ops/test/helpers/fakes.ts', 'files/STORY-098.fakes.ts.new', '3bf3e54892ce69d4be415d8e43a3014eb7e001fb744f1490be3cf2d168bda51a'],
];
const lf = (s) => s.replace(/\r\n/g, '\n');
for (const [target, , before] of FILES) {
  if (createHash('sha256').update(lf(readFileSync(resolve(root, target), 'utf8'))).digest('hex') !== before) {
    process.stderr.write(`${target}: not the file this amendment was written for (already amended?). Nothing was changed.\n`);
    process.exit(1);
  }
}
if (process.argv.includes('--check')) { process.stdout.write('ok: both files are as expected\n'); process.exit(0); }
for (const [target, source] of FILES) {
  writeFileSync(resolve(root, target), readFileSync(resolve(import.meta.dirname, source), 'utf8'));
  process.stdout.write(`amended ${target}\n`);
}
