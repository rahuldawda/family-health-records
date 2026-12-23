#!/usr/bin/env node
// Amendment to ONE PROTECTED helper (qa-lead, 23 Dec 2026, fast path, diagnostics only): psqlDb in e2e/support/seed.ts threw `psql failed: <first stderr line>`. On #113's Android run the first line was the
// harmless `NOTICE:  truncate cascades to table "activity_log"`, so the real ERROR behind the non-zero exit was lost. The message now carries every stderr line that starts `ERROR:`, `DETAIL:` or `HINT:`,
// or, when there is none, the last 20 stderr lines. Never data values: the quoted values in a DETAIL line (`Key (id)=(...)`, `Failing row contains (...)`) are replaced by `(...)`.
// Nothing else changes: the same command, the same status check, the same return value. seed.ts holds the only psql wrapper (seed-s5b.ts and the others import psqlDb).
//   node docs/testing/s5-protected-amendments/amend-seed-psql-errors.mjs --check
//   node docs/testing/s5-protected-amendments/amend-seed-psql-errors.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'e2e/support/seed.ts';
const OLD = "    if (r.status !== 0) throw new Error(`psql failed: ${r.stderr.split('\\n')[0]}`);";
const NEW = [
  "    if (r.status !== 0) throw new Error(`psql failed: ${psqlWhy(r.stderr)}`);",
].join('\n');
const HELPER = [
  "/** What to say about a failed psql run: the ERROR, DETAIL and HINT lines (data values in a DETAIL line are cut out), else the last 20 lines. The first line alone is often a NOTICE. */",
  "export function psqlWhy(stderr: string | null | undefined): string {",
  "  const lines = (stderr ?? '').split('\\n').map((l) => l.trimEnd()).filter((l) => l !== '');",
  "  const key = lines.filter((l) => /^(ERROR|DETAIL|HINT):/.test(l)).map((l) => (l.startsWith('DETAIL:') ? l.replace(/\\([^)]*\\)/g, '(...)') : l));",
  "  return (key.length > 0 ? key : lines.slice(-20)).join(' | ') || 'no message on stderr';",
  "}",
  "",
  "",
].join('\n');
const MARK = "/** A Db that shells out to psql";
const text = readFileSync(resolve(root, F), 'utf8');
const n = [OLD, MARK].map((s) => text.split(s).length - 1);
if (n[0] !== 1 || n[1] !== 1) { process.stderr.write(`${F}: expected each old text exactly once, found ${n.join(' and ')} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: both old texts are found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(OLD, () => NEW).replace(MARK, () => HELPER + MARK));
process.stdout.write(`amended ${F}\n`);
