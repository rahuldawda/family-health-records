#!/usr/bin/env node
// Amendment to two PROTECTED tests, team lead fast path: type-only (21 Dec 2026). No value, assertion or runtime change.
// 1) apps/mobile/test/STORY-051.emergency-card-screen.test.tsx: catalogue lookups are typed string | undefined (TS2345); a non-null assertion on each key
//    (a missing key still fails the test, because fmt of undefined does not equal the rendered text). Same kind as amend-051-web-types.
// 2) apps/mobile/test/STORY-095.check-target-sdk.test.ts: with expo-sqlite's types loaded (S5-B3), NodeJS.ProcessEnv gains a required NODE_ENV, so the
//    sandbox's minimal `{ PATH }` env no longer type-checks (TS2769). The env stays exactly { PATH } at runtime; only its type is asserted.
//
//   node docs/testing/s5-protected-amendments/amend-b3-mobile-types.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-mobile-types.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'apps/mobile/test/STORY-051.emergency-card-screen.test.tsx', all: [
    ['fmt(cat.lastUpdated,', 'fmt(cat.lastUpdated!,'],
    ['fmt(cat.call,', 'fmt(cat.call!,'],
    ['fmt(cat.callLabel,', 'fmt(cat.callLabel!,'],
    ['fmt(cat.noDialler,', 'fmt(cat.noDialler!,'],
    ['fmt(cat.emptyCalm,', 'fmt(cat.emptyCalm!,'],
  ] },
  { file: 'apps/mobile/test/STORY-095.check-target-sdk.test.ts', all: [
    ["env: { PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH ?? ''}` }, encoding", "env: { PATH: `${join(root, 'bin')}${delimiter}${process.env.PATH ?? ''}` } as NodeJS.ProcessEnv, encoding"],
  ] },
];

const problems = [];
const out = jobs.map((j) => {
  let text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old, neu] of j.all) {
    const n = text.split(old).length - 1;
    if (n < 1) problems.push(`${j.file}: old text not found: ${old}`);
    text = text.split(old).join(neu);
  }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found\n'); process.exit(0); }
jobs.forEach((j, i) => { writeFileSync(resolve(root, j.file), out[i]); process.stdout.write(`amended ${j.file}\n`); });
