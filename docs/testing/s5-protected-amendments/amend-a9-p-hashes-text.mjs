#!/usr/bin/env node
// Amendment to TWO PROTECTED pgTAP files (S5-A9, 23 Dec 2026), qa-lead approval needed: the signature that is asserted changes.
// Security review of PR 121, L-A9-1: `find_duplicate_documents(p_hashes text[])` makes PostgREST cast the argument before the function runs, so a POST with a JSON string, or a GET with a bare hash,
// puts the hash in the answer and the Postgres log. The argument is now `text` holding a JSON array, checked inside the function with fixed words.
// What changes: the signature in the catalogue cases (text[] to text), and the SQL calls, which pass the same entries as a JSON array (`to_jsonb(...)::text`; a null array stays a null argument).
// Every case, expected answer and plan count stays. The backstop `find_duplicates(uuid, text[])` is not touched.
//
//   node docs/testing/s5-protected-amendments/amend-a9-p-hashes-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a9-p-hashes-text.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const fn = 'find_duplicate_documents';
// each step: [old text, new text, how many times it must be found]
const plan = [
  ['backend/supabase/tests/STORY-009_duplicate_check.test.sql', [
    [`public.${fn}(p_hashes text[]) returns jsonb`, `public.${fn}(p_hashes text, a JSON array) returns jsonb`, 1],
    [`r := public.${fn}(p_hashes);`, `r := public.${fn}(to_jsonb(p_hashes)::text);`, 1],
    [`'${fn}', array['text[]']`, `'${fn}', array['text']`, 1],
    [`${fn}(text[])`, `${fn}(text)`, 8],
  ]],
  ['backend/supabase/tests/STORY-010_find_duplicate_documents_roles.test.sql', [
    [`public.${fn}(p_hashes text[]) returns jsonb`, `public.${fn}(p_hashes text, a JSON array) returns jsonb`, 1],
    [`public.${fn}(p_hashes)`, `public.${fn}(to_jsonb(p_hashes)::text)`, 2],
    [`public.${fn}(array[repeat('1', 64)])`, `public.${fn}(to_jsonb(array[repeat('1', 64)])::text)`, 2],
    [`'${fn}', array['text[]']`, `'${fn}', array['text']`, 1],
    [`${fn}(text[])`, `${fn}(text)`, 6],
  ]],
];

const problems = [];
const out = [];
for (const [file, steps] of plan) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, neu, want] of steps) {
    const n = text.split(old).length - 1;
    if (n !== want) { problems.push(`${file}: expected ${want} of ${JSON.stringify(old)}, found ${n}`); break; }
    text = text.split(old).join(neu);
  }
  out.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
