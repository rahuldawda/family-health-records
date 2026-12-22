#!/usr/bin/env node
// Fix of PROTECTED pgTAP files and fixtures (backend-engineer, S5-A10, 22 Dec 2026), no change of intent.
// Why: the S5-A10 migration (20261222050000) adds the TL-4 check `lab_values_source_required` (a value needs document_id and page_no unless source_deleted) and the P-M1 server
// switch for `auto_accepted` inserts (off by default). Seeds and helpers that insert a value without a page, or delete a document directly while its values still point at it,
// now need a page_no, or the label the purge sets first (`source_deleted = true, page_no = null`); the M3 test of the parser's auto_accepted value turns the switch on.
// Every assertion is untouched. Each old text is found exactly once.
//
//   node docs/testing/s5-protected-amendments/amend-a10-source-required.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a10-source-required.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  { file: "backend/supabase/tests/fixtures/rls_documents.psql",
    old: "insert into public.lab_values (id, document_id, profile_id, raw_text)\n  select ('00000000-0000-0000-0000-0000000000e' || substr(id::text, 36, 1))::uuid, id, profile_id, 'Synthetic value' from public.documents;",
    neu: "insert into public.lab_values (id, document_id, profile_id, page_no, raw_text)\n  select ('00000000-0000-0000-0000-0000000000e' || substr(id::text, 36, 1))::uuid, id, profile_id, 1, 'Synthetic value' from public.documents;" },
  { file: "backend/supabase/tests/fixtures/trash_docs.psql",
    old: "insert into public.lab_values (id, document_id, profile_id, raw_text) values\n  ('00000000-0000-0000-0000-000000000ef1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', 'Synthetic value'),\n  ('00000000-0000-0000-0000-000000000ef2', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000c2', 'Synthetic value');",
    neu: "insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) values\n  ('00000000-0000-0000-0000-000000000ef1', '00000000-0000-0000-0000-0000000000f1', '00000000-0000-0000-0000-0000000000c1', 1, 'Synthetic value'),\n  ('00000000-0000-0000-0000-000000000ef2', '00000000-0000-0000-0000-0000000000f2', '00000000-0000-0000-0000-0000000000c2', 1, 'Synthetic value');" },
  { file: "backend/supabase/tests/STORY-059_documents_backend.test.sql",
    old: "execute format('insert into public.lab_values (profile_id, document_id, raw_text) values (%L, %L, ''synthetic'')', v_profile, v_doc);",
    neu: "execute format('insert into public.lab_values (profile_id, document_id, page_no, raw_text) values (%L, %L, 1, ''synthetic'')', v_profile, v_doc);" },
  { file: "backend/supabase/tests/STORY-059_documents_backend.test.sql",
    old: "delete from public.documents where id = '00000000-0000-0000-0000-0000000003c7';",
    neu: "update public.lab_values set source_deleted = true, page_no = null where document_id = '00000000-0000-0000-0000-0000000003c7';\ndelete from public.documents where id = '00000000-0000-0000-0000-0000000003c7';" },
  { file: "backend/supabase/tests/STORY-059_documents_hardening.test.sql",
    old: "select plan(36);\n\\ir fixtures/rls_fixture.psql\n",
    neu: "select plan(36);\n\\ir fixtures/rls_fixture.psql\n-- S5-A10 (P-M1): the server switch for auto_accepted values is off by default; this file tests the rest of the insert policy, so the service role turns it on\nupdate app.settings set auto_accept_enabled = true;\n" },
  { file: "backend/supabase/tests/STORY-059_documents_hardening.test.sql",
    old: "insert into public.lab_values (profile_id, document_id, origin, verification_status, %s) values (%L, %L, %L, %L, %s)', p_extra_col,",
    neu: "insert into public.lab_values (profile_id, document_id, page_no, origin, verification_status, %s) values (%L, %L, 1, %L, %L, %s)', p_extra_col," },
  { file: "backend/supabase/tests/STORY-059_documents_hardening.test.sql",
    old: "insert into public.lab_values (profile_id, document_id, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000004d1', 'x')$$)",
    neu: "insert into public.lab_values (profile_id, document_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000c7', '00000000-0000-0000-0000-0000000004d1', 1, 'x')$$)" },
  { file: "backend/supabase/tests/STORY-059_rls_upload_edit.test.sql",
    old: "insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 'Synthetic')$$), 'ok'",
    neu: "insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000e0', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic')$$), 'ok'" },
  { file: "backend/supabase/tests/STORY-061_rls_restore.test.sql",
    old: "delete from public.documents where id = pg_temp.id('d5');",
    neu: "update public.lab_values set source_deleted = true, page_no = null where document_id = pg_temp.id('d5');\ndelete from public.documents where id = pg_temp.id('d5');" },
  { file: "backend/supabase/tests/STORY-099_storage_usage.test.sql",
    old: "delete from public.documents where id = '00000000-0000-0000-0000-0000000000d1';",
    neu: "update public.lab_values set source_deleted = true, page_no = null; -- what the purge does before the row goes (S5-A10, TL-4)\ndelete from public.documents where id = '00000000-0000-0000-0000-0000000000d1';" },
  { file: "backend/supabase/tests/STORY-070_upload_log.test.sql",
    old: "insert into public.lab_values (id, document_id, profile_id, raw_text) values ('00000000-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-0000000000c7', 'Synthetic')$$), 'ok'",
    neu: "insert into public.lab_values (id, document_id, profile_id, page_no, raw_text) values ('00000000-0000-0000-0000-0000000000ee', '00000000-0000-0000-0000-00000000dd01', '00000000-0000-0000-0000-0000000000c7', 1, 'Synthetic')$$), 'ok'" }
];

const texts = new Map();
let bad = 0;
for (const e of edits) {
  const t = texts.get(e.file) ?? readFileSync(resolve(root, e.file), 'utf8');
  const n = t.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: expected the old text exactly once, found ${n}.\n`); bad++; continue; }
  texts.set(e.file, t.replace(e.old, () => e.neu));
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [file, t] of texts) writeFileSync(resolve(root, file), t);
process.stdout.write(`amended ${texts.size} files (${edits.length} edits)\n`);
