#!/usr/bin/env node
// Amendment to a PROTECTED spec (S5-A11, e2e/web/STORY-014-value-review.spec.ts, "Bigger and Smaller"), qa-lead, 22 Dec 2026, on design's condition for PR #125. The row picture opens at the FIRST READABLE zoom step (the row at least 32 px tall:
// `firstReadableStep`) at 768 and 1280x720 as well, not only below 500 px; at 768 the printed text is about 10 px at 100 percent. The old expected value (100 percent first at 768) changes; every other assertion stays:
// Bigger steps through the configured steps and stops at the last, Smaller steps back and stops at 100 percent, nothing scrolls sideways.
//
//   node docs/testing/s5-protected-amendments/amend-a11-first-readable-step.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-first-readable-step.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-014-value-review.spec.ts';
const edits = [
  ["import { allowedUnits, cropView } from '../../packages/core/src/index.ts';", "import { REVIEW_CONFIG, allowedUnits, cropView, firstReadableStep } from '../../packages/core/src/index.ts';"],
  [`  const widths: number[] = [(await img.boundingBox())!.width];
  for (let i = 0; i < 3; i++) { await T(page, 'review-crop-bigger').click(); widths.push((await img.boundingBox())!.width); }
  const base = widths[0]!;
  expect(widths.map((x) => Math.round((x / base) * 100) / 100)).toEqual([1, 1.5, 2, 3]);
  await T(page, 'review-crop-bigger').click();
  expect(Math.round(((await img.boundingBox())!.width / base) * 100) / 100).toBe(3);
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  expect(Math.round(((await img.boundingBox())!.width / base) * 100) / 100).toBe(1);`,
`  const first = (await img.boundingBox())!.width;
  // the width at 100 percent: step Smaller to the floor
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  const base = (await img.boundingBox())!.width;
  const steps = REVIEW_CONFIG.zoomSteps;
  const ratio = (x: number) => Math.round((x / base) * 100) / 100;
  // it OPENED at the first readable step: the row at least 32 px tall (design's condition, PR #125), at 768 as at 360
  const view = cropView(rowBy('LDL').box)!;
  const natural = await img.evaluate((e) => ({ w: (e as HTMLImageElement).naturalWidth, h: (e as HTMLImageElement).naturalHeight }));
  const open = firstReadableStep(base * (natural.h / natural.w) * view.row.h, steps);
  expect(ratio(first), 'the opening step').toBe(steps[open]);
  expect(open, 'at 768 the picture does not open at 100 percent').toBeGreaterThan(0);
  const widths: number[] = [];
  for (let i = open; i < steps.length; i++) { if (i > open) await T(page, 'review-crop-bigger').click(); widths.push((await img.boundingBox())!.width); }
  expect(widths.map(ratio)).toEqual(steps.slice(open));
  await T(page, 'review-crop-bigger').click();
  expect(ratio((await img.boundingBox())!.width)).toBe(steps[steps.length - 1]);
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  expect(ratio((await img.boundingBox())!.width)).toBe(1);`],
];
let text = readFileSync(resolve(root, file), 'utf8');
for (const [old] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [old, neu] of edits) text = text.replace(old, () => neu);
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
