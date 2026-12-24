#!/usr/bin/env node
// Amendment to a PROTECTED spec (STORY-103 AC8), for the qa-lead (24 Dec 2026): the assertion on the font list changes in form only.
// getComputedStyle().fontFamily is the same list in every browser, but Chromium puts quotation marks round names with a space and Firefox does not (PR #174, web-e2e shard 12/12, job 159259111337).
// The list is compared without the quotation marks: the same seven families in the same order, exactly.
//
//   node docs/testing/s5-protected-amendments/amend-103-font-list-quotes.mjs --check
//   node docs/testing/s5-protected-amendments/amend-103-font-list-quotes.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-103-palettes.spec.ts';
const old = `.fontFamily)).toBe('system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif');`;
const next = `.fontFamily.replaceAll('"', ''))).toBe('system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif');`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the font list assertion is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
