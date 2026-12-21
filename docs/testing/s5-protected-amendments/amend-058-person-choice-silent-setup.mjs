#!/usr/bin/env node
// Amendment to a PROTECTED pgTAP file (backend/supabase/tests/STORY-058_person_choice_more.test.sql), qa-lead, 21 Dec 2026, for the team lead to apply (fast path).
// Why: line 43 is a setup call, `select pg_temp.pick(...)`, that prints a result row ("ok") into the TAP stream, so prove counts 24 against plan(23) and reports "Tests out of sequence".
// The fix makes the setup call non-printing (a DO block with PERFORM). No assertion changes and the plan count stays 23.
//
//   node docs/testing/s5-protected-amendments/amend-058-person-choice-silent-setup.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-person-choice-silent-setup.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-058_person_choice_more.test.sql';

const OLD = "select pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c2');\n";
const NEW = "do $f$ begin perform pg_temp.pick('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-0000000000c2'); end $f$;\n";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
