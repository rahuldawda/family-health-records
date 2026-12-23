#!/usr/bin/env node
// public.find_duplicates takes p_hashes as text (a JSON array), not text[] (migration 20261222110000: a wrong shape must not put a hash into an error). Two protected pgTAP files name the text[] form.
// This changes the SIGNATURE they name and the way their helpers PASS the hashes (array_to_json). No expected result changes. The helpers keep their text[] parameter, so no call of them changes.
// NOT APPLIED by its author: the qa-lead approves it.
//
//   node docs/testing/s5-protected-amendments/amend-001-find-duplicates-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-001-find-duplicates-text.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/tests/';

// [old, new, how many times the old text is there]
const jobs = {
  [`${T}STORY-001_find_duplicates.test.sql`]: [
    ["array['uuid', 'text[]'], 'STORY-001 R6 public.find_duplicates(uuid, text[]) exists'", "array['uuid', 'text'], 'STORY-001 R6 public.find_duplicates(uuid, text) exists'", 1],
    ["'public.find_duplicates(uuid, text[])'", "'public.find_duplicates(uuid, text)'", 5],
    ['public.find_duplicates(pg_temp.id(p_profile), p_hashes)', 'public.find_duplicates(pg_temp.id(p_profile), array_to_json(p_hashes)::text)', 1],
  ],
  [`${T}STORY-009_duplicate_check.test.sql`]: [
    ["array['uuid', 'text[]'], 'STORY-009 AC-2 guard: the backstop public.find_duplicates(uuid, text[]) of create-upload is still there, unchanged'", "array['uuid', 'text'], 'STORY-009 AC-2 guard: the backstop public.find_duplicates(uuid, text) of create-upload is still there'", 1],
    ["'public.find_duplicates(uuid, text[])'", "'public.find_duplicates(uuid, text)'", 1],
  ],
};

const problems = [];
const texts = Object.entries(jobs).map(([file, edits]) => {
  const text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, , want] of edits) { const n = text.split(old).length - 1; if (n !== want) problems.push(`${file}: expected the old text ${want} time(s), found ${n}: ${old.slice(0, 70)}`); }
  return [file, text, edits];
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, before, edits] of texts) {
  let text = before;
  for (const [old, neu] of edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, file), text);
  process.stdout.write(`amended ${file}\n`);
}
