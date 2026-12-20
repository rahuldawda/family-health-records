#!/usr/bin/env node
// Amendment to a PROTECTED test helper (S5-A2 golden harness), team-lead fast path: test setup only, no assertion or expected value.
// The harness passed `isEvalSupported: false` to PDF.js, an option pdfjs-dist 6.5.438 no longer has (ADR-010; it is ignored at run time and
// fails `pnpm typecheck`). It is removed instead of shimming the library's types. "No eval" is proven by ADR-010's SR-42 checks (CSP, e2e
// CSP-violation guard, dist grep), not by this Node-only harness.
//
//   node docs/testing/s5-protected-amendments/amend-a2-harness-eval-option.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a2-harness-eval-option.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/golden/harness.ts';
const old = 'data: new Uint8Array(readFileSync(fx.pdf!)), isEvalSupported: false, useSystemFonts: false';
const neu = 'data: new Uint8Array(readFileSync(fx.pdf!)), useSystemFonts: false';

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
