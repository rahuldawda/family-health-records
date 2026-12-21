#!/usr/bin/env node
// Fix of a test helper in ONE PROTECTED web test (qa-lead, 21 Dec 2026), no change of intent. The web test of the emergency card form (STORY-050, S5-B2) reads CSS rules with a regex that begins each match
// with the closing brace of the previous rule; the previous match has already consumed that brace, so only every other rule is seen, and whether the test finds `.ec-input`, `.ec-select` and `.ec-button`
// depends on how the stylesheet is laid out. The helper now strips comments and matches every `selector { body }` pair; the assertions are untouched.
//
//   node docs/testing/s5-protected-amendments/amend-050-css-rule-helper.mjs --check
//   node docs/testing/s5-protected-amendments/amend-050-css-rule-helper.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/web/test/STORY-050.emergency-card-form.test.tsx';
const old = 'const rule = (sel: string) => [...css.matchAll(/(?:^|\\})\\s*([^{}@]+)\\{([^}]*)\\}/g)]';
const neu = "const rule = (sel: string) => [...css.replace(/\\/\\*[\\s\\S]*?\\*\\//g, '').matchAll(/([^{}@]+)\\{([^}]*)\\}/g)]";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
