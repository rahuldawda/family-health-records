#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-096 AC1), team lead fast path: scoping only (21 Dec 2026). The "no alias of console" scan lists the logger modules that may name `console`.
// Security finding M-86-1 and the qa-lead's protected contract (docs/testing/s5/S5-0b.md, "Release logging on Android") added two modules whose only job is to silence `console`
// in release builds: apps/mobile/src/release-logging.ts and apps/mobile/src/install-release-logging.ts. They join the list. Every other file is still scanned; no assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-096-log-registry-release-logging.mjs --check
//   node docs/testing/s5-protected-amendments/amend-096-log-registry-release-logging.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'packages/core/test/STORY-096.log-registry.test.ts';
const old = "const loggers = ['packages/core/src/logger.ts', 'backend/supabase/functions/_shared/log.ts', ...LINT_TOOL_FILES];";
const neu = "// the Android release-logging seams (M-86-1, S5-0b.md \"Release logging on Android\") silence console, so they name it\n"
  + "    const loggers = ['packages/core/src/logger.ts', 'backend/supabase/functions/_shared/log.ts', 'apps/mobile/src/release-logging.ts', 'apps/mobile/src/install-release-logging.ts', ...LINT_TOOL_FILES];";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
