#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-088 purge, AC4 atomic case), team-lead fast path: scoping only.
// `payload::text like '%a2%'` also matched unrelated Auth audit rows that a real local stack writes (any uuid containing "a2"), so it saw 32
// rows instead of the 2 seeded ones. It now uses the same exact predicate as the test after it (actor_id or traits.user_id equal to the
// account id). The expected value (2) is unchanged.
//
//   node docs/testing/s4/amend-s4-10-audit-scope.mjs --check
//   node docs/testing/s4/amend-s4-10-audit-scope.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-088_purge_account.test.sql';
const old = "where payload::text like '%a2%'$$), 2, 'STORY-088 AC4 and the audit rows are still there');";
const neu = "where payload->>'actor_id' = '00000000-0000-0000-0000-0000000000a2' or payload->'traits'->>'user_id' = '00000000-0000-0000-0000-0000000000a2'$$), 2, 'STORY-088 AC4 and the audit rows are still there');";

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
