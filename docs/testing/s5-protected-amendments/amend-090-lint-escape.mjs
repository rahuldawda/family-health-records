#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-090 web footer), team-lead fast path: lint only, behaviour identical.
// `[.\-]` has a useless escape (ESLint no-useless-escape); `[.-]` matches exactly the same two characters (a trailing `-` is literal).
//
//   node docs/testing/s5-protected-amendments/amend-090-lint-escape.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-lint-escape.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/web/test/STORY-090.disclaimer-footer.test.tsx';
const old = 'sel.replace(/[.\\-]/g, ';
const neu = 'sel.replace(/[.-]/g, ';

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
