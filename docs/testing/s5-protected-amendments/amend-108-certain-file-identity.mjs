#!/usr/bin/env node
// Test-data fix to seven PROTECTED files (STORY-108): a file's values are now accepted only when it names one patient and one date (packages/core/src/extraction/certain-file.ts). These tests build
// pages without either, so their controls would wait for that reason and their hold cases could no longer fail for their own reason. Each call now goes through test/helpers/identity.ts,
// which adds the two lines to every page when the file has none. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-108-certain-file-identity.mjs --check
//   node docs/testing/s5-protected-amendments/amend-108-certain-file-identity.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const layouts = [['readLayouts({ pages: layouts', 'readLayouts({ pages: withIdentity(layouts)', 1]];
const edits = {
  'hold-variants': layouts,
  'section-holds': layouts,
  'wrong-sample-person': layouts,
  'scanned-pages': layouts,
  'hostile-pages': layouts,
  'urea-tgl-lift': [['readLayouts({ pages: [page] }', 'readLayouts({ pages: withIdentity([page]) }', 1]],
  'job-values': [['layouts: vi.fn(async () => ({ pages })),', 'layouts: vi.fn(async () => ({ pages: withIdentity(pages) })),', 1], ['readLayouts({ pages: [page()] }', 'readLayouts({ pages: withIdentity([page()]) }', 3]],
};
const files = new Map();
const problems = [];
for (const [name, list] of Object.entries(edits)) {
  const file = `packages/core/test/STORY-108.${name}.test.ts`;
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to, times] of list) {
    const found = text.split(from).length - 1;
    if (found !== times) problems.push(`${file}: expected ${times}, found ${found}: ${from}`);
    else text = text.split(from).join(to);
  }
  const first = text.indexOf('\nimport ');
  files.set(file, `${text.slice(0, first)}\nimport { withIdentity } from './helpers/identity.ts';${text.slice(first)}`);
}
if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`);
  process.exit(1);
}
if (process.argv.includes('--check')) process.stdout.write(`check ok: ${files.size} files\n`);
else {
  for (const [file, text] of files) writeFileSync(resolve(root, file), text);
  process.stdout.write(`applied: ${files.size} files\n`);
}
