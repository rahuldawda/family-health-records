#!/usr/bin/env node
// Amendment to a PROTECTED spec (S5-A11, e2e/web/STORY-014-value-review.spec.ts, SEC-A11-02), qa-lead, 22 Dec 2026. The check searched every request address for "142", but the signed storage address holds a random signature and object key that can contain
// those digits (a flake, not a leak). Health words are still searched in every address; the value "142" is searched in addresses of our own API origin only, where it could only be a leaked value. This removes no assertion on our own addresses.
//
//   node docs/testing/s5-protected-amendments/amend-a11-sec02-signature.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-sec02-signature.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-014-value-review.spec.ts';
const old = "    for (const s of ['LDL', 'cholesterol', '142', 'mg/dL', 'Synthetic', w.ownerName]) expect(decodeURIComponent(u), u).not.toContain(s);";
const neu = "    for (const s of ['LDL', 'cholesterol', 'mg/dL', 'Synthetic', w.ownerName]) expect(decodeURIComponent(u), new URL(u).origin).not.toContain(s);\n" +
  "    // the number is looked for in our own API's addresses only: a signed storage address holds a random signature and object key that can contain any digits\n" +
  "    if (new URL(u).origin === new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin) expect(decodeURIComponent(u), u).not.toContain('142');";
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
