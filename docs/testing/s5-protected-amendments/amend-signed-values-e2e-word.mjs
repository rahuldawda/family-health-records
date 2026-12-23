#!/usr/bin/env node
// Amendment (react-developer, 23 Dec 2026) for signed results (docs/design/contracts/SIGNED-VALUES.md): a card's status type has a fifth value, 'unclear', so the STORY-028 spec's
// table of status words no longer type-checks without its word. The spec's seed has no signed result and every check stays as it is; only the fifth word is added.
// Node only: node docs/testing/s5-protected-amendments/amend-signed-values-e2e-word.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/web/STORY-028-health-summary.spec.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const old = "no_range: 'No range on report' }[c.status]";
const next = "no_range: 'No range on report', unclear: \"Can't tell if High or Low\" }[c.status]";
const text = readFileSync(path, 'utf8');
const found = text.split(old).length - 1;
if (found !== 1) {
  process.stderr.write(`${file}: expected 1 of ${JSON.stringify(old)}, found ${found}. Nothing was changed.\n`);
  process.exit(1);
}
const check = process.argv.includes('--check');
if (!check) writeFileSync(path, text.replace(old, () => next));
process.stdout.write(`${check ? 'would change' : 'changed'} 1 file\n`);
