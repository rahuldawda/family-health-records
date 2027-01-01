// Filters what `supabase db push` prints, because the job log of a public repository is public (deploy-backend.yml).
// When a migration fails on a stored value, the CLI prints Postgres' message and its DETAIL, and both can hold the value. Run with CLI 3.8.0 on a local Postgres 16 and made-up rows, 1 Jan 2027:
// `invalid input syntax for type integer: "<the value>"`, `Key (n)=(<the value>) already exists.` So only lines whose whole shape is known pass, file names only when they are in the repository, and of an
// error only the SQLSTATE code and the number of the statement. The CLI prints an error over several lines, or as one line of JSON when it thinks that a program reads it.
// To see the full message, run the same migration on a local stack (docs/CI.md). Only node: built-ins; runs with `supabase db push ... 2>&1 | node ops/migration-log.ts`.
import { readdirSync } from 'node:fs';
import { createInterface } from 'node:readline';
import type { Readable, Writable } from 'node:stream';
import { stripVTControlCharacters } from 'node:util';

const MIGRATIONS = new URL('../backend/supabase/migrations/', import.meta.url);
const FILE = '([0-9]{14}_[A-Za-z0-9_-]{1,120}\\.sql)';
const TARGET = 'project [A-Za-z0-9._-]{1,60} \\([a-z]{20}\\) · production';
// Every line of the 31 deploys until 31 Dec 2026 (CLI 3.7.0 and 3.8.0) matches one of these.
const KNOWN = [
  new RegExp(`^Applying migration ${FILE}\\.\\.\\.$`),
  new RegExp(`^(?:supabase/migrations/)?${FILE}$`),
  new RegExp(`^Target: ${TARGET}$`),
  new RegExp(`^Confirmed by --yes: Apply [0-9]{1,4} migrations? on ${TARGET}$`),
  /^(?:Initialising login role|Connecting to remote database)\.{3}$/,
  /^At statement: [0-9]{1,3}$/,
  /^(?:Remote database is up to date|Finished supabase db push)\.$/,
  /^Found local migration files to be inserted before the last migration on remote database\.$/,
  /^Rerun the command with --include-all flag to apply these migrations:$/,
  /^Remote migration versions not found in local migrations directory\.$/,
  /^A new version of Supabase CLI is available: v[0-9.]{5,12} \(currently installed v[0-9.]{5,12}\)$/,
  /^We recommend updating regularly for new features and bug fixes: https:\/\/supabase\.com\/docs\/[A-Za-z0-9/#_-]+$/,
];
/** The line as it may be printed, or null when it is not one of the known ones. */
export function publicLine(raw: string, files: ReadonlySet<string>): string | null {
  const line = stripVTControlCharacters(raw).trimEnd();
  for (const re of KNOWN) { const m = re.exec(line); if (m && (m[1] === undefined || files.has(m[1]))) return line; }
  const code = /\bSQLSTATE[ :]{1,2}([0-9A-Z]{5})\b/.exec(line);
  const at = /At statement: ([0-9]{1,3})\b/.exec(line);
  if (code) return `ERROR (SQLSTATE ${code[1]})${at ? ` at statement ${at[1]}` : ''}; the message is not shown, it can hold a stored row`;
  if (/^failed to connect to postgres: /.test(line)) return 'failed to connect to postgres';
  return null;
}

/** Copies the known lines and, at the end, says how many others there were. */
export async function filterLog(input: Readable, output: Writable, files: ReadonlySet<string>): Promise<void> {
  let hidden = 0;
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    if (line.trim() === '') continue;
    const shown = publicLine(line, files);
    if (shown === null) hidden++; else output.write(`${shown}\n`);
  }
  if (hidden > 0) output.write(`${hidden} other line(s) not shown\n`);
}

if (import.meta.main) await filterLog(process.stdin, process.stdout, new Set(readdirSync(MIGRATIONS)));
