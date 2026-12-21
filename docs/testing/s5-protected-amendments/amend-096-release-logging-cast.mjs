#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-096, M-86-1), team lead fast path: a type-only fix, no assertion or expected-value change (21 Dec 2026). `pnpm typecheck` failed TS2352 on one cast
// in apps/mobile/test/STORY-096.release-logging.test.ts, because the console-like object also holds the `originals` key. The cast now goes through `unknown`; the runtime is the same.
//
//   node docs/testing/s5-protected-amendments/amend-096-release-logging-cast.mjs --check
//   node docs/testing/s5-protected-amendments/amend-096-release-logging-cast.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-096.release-logging.test.ts';
const old = 'expect((o as Record<string, ReturnType<typeof vi.fn>>)[m]).toHaveBeenCalledWith';
const neu = 'expect((o as unknown as Record<string, ReturnType<typeof vi.fn>>)[m]).toHaveBeenCalledWith';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
