#!/usr/bin/env node
// Amendment to the PROTECTED slice 1 contract (qa-lead, 23 Dec 2026), the text half of amend-s098-restore-compare-and-list-only.mjs:
// apply both together. It rewrites the four lines that still describe the empty-table restore check and the stored-dump head read.
//   node docs/testing/s5-protected-amendments/amend-s098-contract-restore.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s098-contract-restore.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const target = resolve(root, 'docs/testing/SLICE1_ACCEPTANCE.md');

// [start of the old line, text the old line must hold, the new line]
const EDITS = [
  [
    '- `export function checkStoredDump',
    'reads only that one object\'s head',
    "- `export function checkStoredDump(d: { listObjects(): Promise<{ key: string; lastModified: string; size: number }[]> }, now: Date): Promise<'PASS' | 'FAIL'>`: newest `db-YYYY-MM-DD.dump.age` by `lastModified`; `PASS` iff it is at most 48 h old and its size is at least `MIN_DUMP_BYTES` (20,000); uses the listing only and never reads the object; any throw gives `FAIL`; tombstones are ignored.",
  ],
  [
    '- CLI `node ops/check-stored-dump.ts`',
    'B2 read-only config',
    '- CLI `node ops/check-stored-dump.ts`: B2 list-only config from env (`B2_S3_ENDPOINT`, `B2_BACKUP_BUCKET`, `B2_USAGE_KEY_ID`, `B2_USAGE_APPLICATION_KEY`); stdout `PASS`/`FAIL` only (stderr empty), exit 0/1; with no config it prints `FAIL`, exit 1.',
  ],
  [
    '- Flow: work in `mktemp -d`',
    'fhr:empty-tables',
    '- Flow: work in `mktemp -d` under `$TMPDIR` with a `trap` that removes it on every exit path; `age-keygen -o <key>`, public key from `age-keygen -y <key>`. One source `psql` session (statements on stdin, no `-c`) opens `begin isolation level repeatable read read only`, sets `row_security = off`, counts every table in schema `public`, and `auth.users` and `auth.identities` (SQL comment `/* fhr:table-counts */`, one `<table> <rows>` line each), exports its snapshot and stays open while `pg_dump --format=custom --snapshot=<id> <pooler url> | age -r <public key> > <dump.age>` runs. Then check the dump starts with `age-encryption.org/v1`; `age -d -i <key> <dump.age> | pg_restore --dbname <RESTORE_TARGET_URL>`; run the same count SQL on `RESTORE_TARGET_URL` with `psql -X -q -t -A -v ON_ERROR_STOP=1 -c` and compare: a table missing, extra or with another row count means FAIL, and so does a source with no public table or without either of the two sign-in tables. Last, the SQL with `/* fhr:migration-version */` prints the latest applied migration version, which must equal the expected one.',
  ],
  [
    '- stdout exactly `PASS\\n` (exit 0)',
    'an empty-table list',
    '- stdout `PASS\\n` (exit 0), or `FAIL\\n` (exit 1) followed, when tables differ, by one `table: <name>` line each; no counts and no data; stderr empty (silence child stderr); no `aws` call. Any failing step, a differing table or a version mismatch prints `FAIL`.',
  ],
];

const lines = readFileSync(target, 'utf8').split('\n');
const at = EDITS.map(([start, holds]) => {
  const found = lines.flatMap((l, i) => (l.startsWith(start) && l.includes(holds) ? [i] : []));
  if (found.length !== 1) {
    process.stderr.write(`expected one line starting "${start}", found ${found.length} (already amended?). Nothing was changed.\n`);
    process.exit(1);
  }
  return found[0];
});
if (process.argv.includes('--check')) { process.stdout.write('ok: the four lines are as expected\n'); process.exit(0); }
EDITS.forEach(([, , next], i) => { lines[at[i]] = next; });
writeFileSync(target, lines.join('\n'));
process.stdout.write('amended the slice 1 contract\n');
