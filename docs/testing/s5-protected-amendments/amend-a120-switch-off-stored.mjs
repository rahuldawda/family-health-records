#!/usr/bin/env node
// Change to TWO PROTECTED pgTAP files (PR #120, security review of PR #125, C1: migration 20261222080000 no longer turns auto-accept on). NEEDS THE QA-LEAD: one assertion changes.
//  1. STORY-059_edit_hardening: the stored switch after the migrations is now asserted to be OFF (was ON). The comment on the next line is reworded; its statement stays.
//  2. STORY-013_auto_accept_floor: the file turns the switch on inside its own transaction, so every floor case still runs. No assertion changes; the plan count stays 13.
// Each old text is found exactly once or nothing is written.
//
//   node docs/testing/s5-protected-amendments/amend-a120-switch-off-stored.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a120-switch-off-stored.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  {
    file: 'backend/supabase/tests/STORY-059_edit_hardening.test.sql',
    old: "select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'true', 'STORY-059 P-M1: after migration 20261222080000 the stored switch is on (O1)');",
    neu: "select is(pg_temp.svc('select auto_accept_enabled::text from app.settings'), 'false', 'STORY-059 P-M1: after migration 20261222080000 the stored switch is off');",
  },
  {
    file: 'backend/supabase/tests/STORY-059_edit_hardening.test.sql',
    old: '-- after migration 20261222080000 (owner decision O1) the stored state is on; this block tests the off state, so it starts there',
    neu: '-- this block tests the off state, so it starts there',
  },
  {
    file: 'backend/supabase/tests/STORY-013_auto_accept_floor.test.sql',
    old: '\\ir fixtures/rls_documents.psql\n',
    neu: '\\ir fixtures/rls_documents.psql\n-- the server switch is off after the migrations; the floor is proved with it on, inside this transaction\nupdate app.settings set auto_accept_enabled = true;\n',
  },
];

const texts = new Map();
for (const e of edits) {
  const text = texts.get(e.file) ?? readFileSync(resolve(root, e.file), 'utf8');
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${e.file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  texts.set(e.file, text.replace(e.old, () => e.neu));
}
if (check) { process.stdout.write(`ok: ${edits.length} old texts found exactly once\n`); process.exit(0); }
for (const [file, text] of texts) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${texts.size} files (${edits.length} edits)\n`);
