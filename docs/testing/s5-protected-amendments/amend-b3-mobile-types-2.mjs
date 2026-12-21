#!/usr/bin/env node
// Follow-up to amend-b3-mobile-types (team lead fast path, type-only, 21 Dec 2026): TypeScript refuses the direct cast of `{ PATH }` to NodeJS.ProcessEnv (TS2352),
// so it goes through `unknown`. The runtime env is still exactly { PATH }.
//
//   node docs/testing/s5-protected-amendments/amend-b3-mobile-types-2.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-mobile-types-2.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-095.check-target-sdk.test.ts';
const old = "${process.env.PATH ?? ''}` } as NodeJS.ProcessEnv, encoding";
const neu = "${process.env.PATH ?? ''}` } as unknown as NodeJS.ProcessEnv, encoding";
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
