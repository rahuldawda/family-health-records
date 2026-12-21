#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-051 AC4, web), team lead fast path: type-only (21 Dec 2026). `pnpm typecheck` fails TS2345 on three catalogue lookups in
// apps/web/test/STORY-051.emergency-card-web.test.tsx (the catalogue type gives string | undefined). A non-null assertion on each key fixes the type; the values,
// assertions and runtime are unchanged (a missing key would still fail the test, because fmt of undefined does not equal the rendered text).
//
//   node docs/testing/s5-protected-amendments/amend-051-web-types.mjs --check
//   node docs/testing/s5-protected-amendments/amend-051-web-types.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/web/test/STORY-051.emergency-card-web.test.tsx';
const edits = [
  ['fmt(cat.emergency.lastUpdated, {', 'fmt(cat.emergency.lastUpdated!, {'],
  ['fmt(cat.emergency.call, {', 'fmt(cat.emergency.call!, {'],
  ['fmt(cat.emergency.callLabel, {', 'fmt(cat.emergency.callLabel!, {'],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [old, neu] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
