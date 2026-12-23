#!/usr/bin/env node
// Amendment to TWO PROTECTED pgTAP files (S5-A9, 23 Dec 2026), qa-lead approval needed: the signature that is asserted changes.
// Security review of PR 121, L-A9-1: `find_duplicate_documents(p_hashes text[])` makes PostgREST cast the argument before the function runs, so a POST with a JSON string, or a GET with a bare hash,
// puts the hash in the answer and the Postgres log. The argument is now `text` holding a JSON array, checked inside the function with fixed words.
// What changes: the signature in the catalogue cases (text[] to text), and the SQL calls, which pass the same entries as a JSON array (`to_jsonb(...)::text`; a null array stays a null argument).
// Every existing case and expected answer stays. v2 (qa-lead, 23 Dec 2026) ADDS 15 cases for the refused inputs and for GET/HEAD to the STORY-009 file (plan 75 to 90). The backstop `find_duplicates(uuid, text[])` is not touched.
//
//   node docs/testing/s5-protected-amendments/amend-a9-p-hashes-text-v2.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a9-p-hashes-text-v2.mjs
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
    ['select plan(75);', 'select plan(90);', 1],
    ['select * from finish();', `-- ---------- SEC-A9-08 (qa-lead, with the signature change): the argument is text, so the function itself must refuse what is not a JSON array of at most 2 entries, and answer POST only
create function pg_temp.raw(p_text text, p_method text default '') returns jsonb language plpgsql as $f$
declare r jsonb;
begin
  perform pg_temp.act(pg_temp.id('a1'));
  perform set_config('request.method', p_method, true);
  r := public.find_duplicate_documents(p_text); reset role; perform set_config('request.jwt.claims', '', true); perform set_config('request.method', '', true); return r;
exception when others then
  declare s text := sqlstate; m text := sqlerrm; begin reset role; perform set_config('request.jwt.claims', '', true); return jsonb_build_object('err', s, 'msg', m); end;
end $f$;
select is(pg_temp.raw(t) - 'matches', '{"err": "P0001", "msg": "bad_request"}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 ' || what || ' is bad_request, with no value in the answer')
  from (values ('a bare hash that is not JSON', repeat('a', 64)), ('a Postgres array literal', '{' || repeat('1', 64) || '}'), ('truncated JSON', '["' || repeat('1', 64)),
               ('a JSON string', '"' || repeat('1', 64) || '"'), ('a JSON object', '{"sha256": "' || repeat('1', 64) || '"}'), ('a JSON number', '1'), ('JSON null', 'null'), ('an empty string', ''),
               ('an array of 1000 hashes', (select jsonb_agg(repeat('1', 64))::text from generate_series(1, 1000)))) v (what, t);
select is(pg_temp.raw('["' || repeat('1', 1000000) || '"]'), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 an entry of a million characters is ignored');
select is(pg_temp.raw('[1, {"sha256": "' || repeat('1', 64) || '"}]'), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 entries that are not strings are ignored');
select is(pg_temp.raw('[["' || repeat('1', 64) || '"]]'), '{"matches": []}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 a hash inside a nested array is ignored');
select is(pg_temp.ids(pg_temp.raw('["' || repeat('1', 64) || '"]', 'POST')), pg_temp.did('d1')::text, 'STORY-009 AC-2 SEC-A9-08 control: the same hash in a JSON array, by POST, matches');
select is(pg_temp.raw('["' || repeat('1', 64) || '"]', m) - 'matches', '{"err": "P0001", "msg": "method_not_allowed"}'::jsonb, 'STORY-009 AC-2 SEC-A9-08 ' || m || ' is refused before any hash is read')
  from unnest(array['GET', 'HEAD']) m;

select * from finish();`, 1],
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
    text = text.split(old).join(neu); // split/join: no $-patterns in the new text
  }
  out.push([file, text]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
for (const [file, text] of out) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
