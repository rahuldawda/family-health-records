#!/usr/bin/env node
// Amendment (react-developer, 24 Dec 2026). It CHANGES AN ASSERTION, so it needs the qa-lead. It is pushed unapplied; the team lead applies it.
// The file: the protected web e2e spec of STORY-014, value review ("Bigger and Smaller step the picture").
// design-manager-dec23.md sections 136 and 139: "Bigger" and "Smaller" are off at their last step, and the row picture opens at the first step at which the row's box is
// at least 16 px tall (core openingStep, 300 percent if none; it was 32 px), so "not 100 percent at 768" no longer holds and that assertion goes. The presses past an end use `force`, because Playwright waits for an aria-disabled button to be enabled; the step must still not move.
//
//   node docs/testing/s5-protected-amendments/amend-row-picture-opening-step.mjs --check
//   node docs/testing/s5-protected-amendments/amend-row-picture-opening-step.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'e2e/web/STORY-014-value-review.spec.ts';
const path = resolve(import.meta.dirname, '../../..', file);
const changes = [
  ["import { REVIEW_CONFIG, allowedUnits, cropView, firstReadableStep } from '../../packages/core/src/index.ts';",
    "import { REVIEW_CONFIG, allowedUnits, cropView, openingStep } from '../../packages/core/src/index.ts';"],
  ["for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();\n  // wait until",
    "for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click({ force: true });\n  await expect(T(page, 'review-crop-smaller'), 'Smaller is off at the smallest step').toHaveAttribute('aria-disabled', 'true');\n  // wait until"],
  ["// it OPENED at the first readable step: the row at least 32 px tall (design's condition, PR #125), at 768 as at 360",
    "// it OPENED at the first step at which the row is at least 16 px tall (design section 139), at 768 as at 360"],
  ["const open = firstReadableStep(base * (natural.h / natural.w) * view.row.h, steps);",
    "const open = openingStep(base * (natural.h / natural.w) * view.row.h, steps);"],
  ["\n  expect(open, 'at 768 the picture does not open at 100 percent').toBeGreaterThan(0);", ''],
  ["await T(page, 'review-crop-bigger').click();\n  await expect.poll(ratioNow, { message: 'Bigger at the last step stays there' })",
    "await expect(T(page, 'review-crop-bigger'), 'Bigger is off at the largest step').toHaveAttribute('aria-disabled', 'true');\n  await T(page, 'review-crop-bigger').click({ force: true });\n  await expect.poll(ratioNow, { message: 'Bigger at the last step stays there' })"],
  ["for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();\n  await expect.poll(ratioNow, { message: 'Smaller reaches 100 percent' })",
    "for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click({ force: true });\n  await expect.poll(ratioNow, { message: 'Smaller reaches 100 percent' })"],
];
let body = readFileSync(path, 'utf8');
for (const [old, neu] of changes) {
  const n = body.split(old).length - 1;
  if (n !== 1) {
    process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 80)}. Nothing was changed.\n`);
    process.exit(1);
  }
  body = body.replace(old, () => neu);
}
if (process.argv.includes('--check')) process.stdout.write('ok: every old text found exactly once\n');
else {
  writeFileSync(path, body);
  process.stdout.write(`amended ${file}\n`);
}
