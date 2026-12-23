#!/usr/bin/env node
// Amendment to a PROTECTED spec (S5-A11, e2e/web/STORY-014-value-review.spec.ts, "Bigger and Smaller"), qa-lead, 22 Dec 2026, a defect in MY test logic (PR #125 at bf8ea28). The test steps Smaller to the floor to measure the 100 percent width, so the
// picture is then AT 100 percent; the walk expected the opening step (steps[open]) there without pressing Bigger. The walk now first presses Bigger `open` times to come back to the opening step, then walks up as before. Expected values and the opening-step
// assertions are unchanged; the product (it opens at the first readable step) is right.
//
//   node docs/testing/s5-protected-amendments/amend-a11-zoom-walk.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-zoom-walk.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-014-value-review.spec.ts';
const old = "  const widths: number[] = [];\n  for (let i = open; i < steps.length; i++) {\n    if (i > open) await T(page, 'review-crop-bigger').click();\n";
const neu = "  // measuring the 100 percent width left the picture at 100 percent: press Bigger back up to the opening step first (`open` presses), then walk up\n" +
  "  for (let i = 0; i < open; i++) await T(page, 'review-crop-bigger').click();\n" +
  "  const widths: number[] = [];\n  for (let i = open; i < steps.length; i++) {\n    if (i > open) await T(page, 'review-crop-bigger').click();\n";
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
