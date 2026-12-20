#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED pgTAP file (STORY-101 hardening, security finding L17 dropped by the team lead / security as a Low residual risk), prepared by the qa-lead
// for the team lead's fast path. L17 hid every entry about a profile the reader cannot see; that contradicts the protected STORY-071 AC5 (such an entry is shown, nameless),
// so the rule is dropped. The H1 rule stays: consent_withdraw and consent_undo entries are read only by the owner and the profile's creator.
// Changes (expected-value change, stated openly):
//   1. the cell "a member reads no `view` entry about the withdrawn P_K2" now expects 1 (the member reads the entry, as STORY-071 AC5 says), and says so in its name;
//   2. one new cell, so the change is not only a loosening: the same member still reads NO consent_withdraw entry about P_K2 (H1), so what the member reads is the
//      ordinary entry and not a consent entry. The log has no name column, so an entry is ids only by construction; no cell for that. The plan goes from 37 to 38.
//
//   node docs/testing/s4-protected-amendments/amend-101-l17.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-101-l17.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/tests/STORY-101_withdraw_hardening.test.sql';
const edits = [
  { old: 'select plan(37);', new: 'select plan(38);' },
  { old: '-- ---------- L17: other entries about a profile the reader cannot see are hidden\n', new: '-- ---------- L17 dropped (STORY-071 AC5): other entries about a profile the reader cannot see stay visible, nameless; consent_withdraw and consent_undo stay owner and creator only (H1)\n' },
  {
    old: "select is(pg_temp.log_seen(:'m', :'pk2', 'view'), 0, 'STORY-101 L17 a member reads no `view` entry about the withdrawn P_K2');",
    new: "select is(pg_temp.log_seen(:'m', :'pk2', 'view'), 1, 'STORY-101 L17 dropped: a member reads the `view` entry about the withdrawn P_K2 (STORY-071 AC5)');\n"
      + "select is(pg_temp.log_seen(:'m', :'pk2', 'consent_withdraw'), 0, 'STORY-101 H1 but the same member reads no consent_withdraw entry about P_K2');",
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${e.old.slice(0, 80)}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: every old text is found exactly once (1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
