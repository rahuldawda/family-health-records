#!/usr/bin/env node
// Amendment to a PROTECTED test (qa-lead, 20 Dec 2026), setup only, no assertion changes: the purge acts only on a claimed (`purging`) row since the claim fix (#67), and the STORY-083 AC3 setup purged a
// `ready` row directly. The job's claim step is added before that purge, as amend-s4-8-purge-claim.mjs does for the STORY-082 pgTAP file. Searched all of backend/, e2e/, ops/, packages/ and apps/ for
// other callers of purge_document: only the two pgTAP files above (and the new claim file, which claims first) call it; the Edge Function and its sequence test go through the claim.
//
//   node docs/testing/s4/amend-s4-8-claim-083.mjs --check
//   node docs/testing/s4/amend-s4-8-claim-083.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-083_source_deleted.test.sql';
const edits = [
  ['\\ir fixtures/trash_docs.psql',
   '\\ir fixtures/trash_docs.psql\n'
   + "-- the job claims a document before it deletes the object, and the purge acts only on a claimed row (S4-8 claim fix); the claim itself is tested in STORY-082_purge_claim.test.sql\n"
   + "create function pg_temp.claim_job(p_doc text) returns void language plpgsql as $f$ begin set local role service_role; perform public.claim_for_purge(pg_temp.id(p_doc)); reset role; perform set_config('request.jwt.claims', '', true); end $f$;"],
  ["select is(pg_temp.purge('d3'), 'true', 'STORY-083 AC3 setup: the purge removes D_X_C');",
   "select pg_temp.claim_job('d3');\nselect is(pg_temp.purge('d3'), 'true', 'STORY-083 AC3 setup: the purge removes D_X_C');"],
];

const text = readFileSync(resolve(root, file), 'utf8');
const problems = edits.filter(([old]) => text.split(old).length - 1 !== 1).map(([old]) => `${file}: expected the old text exactly once: ${old.slice(0, 60)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
let out = text;
for (const [old, neu] of edits) out = out.replace(old, () => neu);
writeFileSync(resolve(root, file), out);
process.stdout.write(`amended ${file}\n`);
