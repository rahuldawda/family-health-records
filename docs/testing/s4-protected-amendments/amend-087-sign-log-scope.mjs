#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-087 sign-export, SR-17), team-lead fast path: scoping only.
// The world seeds documents after the log is cleared, and the S4-3 upload trigger writes one `upload` entry per seeded
// document, so `count(*)` saw those seed side effects (4 rows, not 1). The total now leaves out `upload` entries, which
// signing never writes. The expected values (0 `view`, 1 entry: the export) are unchanged.
//
//   node docs/testing/s4-protected-amendments/amend-087-sign-log-scope.mjs --check
//   node docs/testing/s4-protected-amendments/amend-087-sign-log-scope.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'backend/supabase/functions/tests/STORY-087.sign-export.int.test.ts';
const old = "    expect(await count(`select count(*) from public.activity_log`)).toBe(1);\n  });";
const neu = "    expect(await count(`select count(*) from public.activity_log where action <> 'upload'`)).toBe(1); // seeding writes `upload` entries; signing writes none\n  });";

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
