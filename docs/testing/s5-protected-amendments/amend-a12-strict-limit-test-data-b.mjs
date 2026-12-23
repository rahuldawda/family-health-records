#!/usr/bin/env node
// Test-data fix to ONE PROTECTED test (S5-A12, security SV1): the row printed exactly on its strict limit (Triglycerides "150" with "< 150", the second such row in the same test) is now held by rule.
// The row is about the cited name Triglycerides, so its number moves off the limit. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-a12-strict-limit-test-data-b.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a12-strict-limit-test-data-b.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../../..', 'packages/core/test/STORY-013.auto-accept-hold.test.ts');
const from = "cells('Triglycerides', '150', 'mg/dL', '< 150')";
const to = "cells('Triglycerides', '140', 'mg/dL', '< 150')";
const text = readFileSync(file, 'utf8');
const found = text.split(from).length - 1;
if (found !== 1) {
  process.stderr.write(`expected 1 occurrence, found ${found}; nothing changed\n`);
  process.exit(1);
}
if (process.argv.includes('--check')) process.stdout.write('check ok: 1 replacement\n');
else {
  writeFileSync(file, text.replace(from, to));
  process.stdout.write('applied\n');
}
