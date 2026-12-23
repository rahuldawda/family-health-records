#!/usr/bin/env node
// Amendment to a PROTECTED spec (S5-A11, e2e/web/STORY-014-value-review.spec.ts, "Bigger and Smaller"), qa-lead, 22 Dec 2026, fast path after web-e2e shard 1 of PR #125 (job 157912813470). A WAIT ONLY: the test read the picture's box right after each
// click, before the resize had landed. Each click now waits (polls) until the picture's width has the step it should have; the expected values and every assertion are unchanged. The width at 100 percent is read once it has stopped changing.
//
//   node docs/testing/s5-protected-amendments/amend-a11-zoom-wait.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-zoom-wait.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-014-value-review.spec.ts';
const edits = [
  [`  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  const base = (await img.boundingBox())!.width;`,
`  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  // wait until the picture has stopped changing size (two readings in a row are the same), then that is the width at 100 percent
  let last = -1;
  await expect.poll(async () => { const x = (await img.boundingBox())!.width; const same = Math.abs(x - last) < 0.5; last = x; return same; }).toBe(true);
  const base = (await img.boundingBox())!.width;`],
  [`  const widths: number[] = [];
  for (let i = open; i < steps.length; i++) { if (i > open) await T(page, 'review-crop-bigger').click(); widths.push((await img.boundingBox())!.width); }
  expect(widths.map(ratio)).toEqual(steps.slice(open));
  await T(page, 'review-crop-bigger').click();
  expect(ratio((await img.boundingBox())!.width)).toBe(steps[steps.length - 1]);
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  expect(ratio((await img.boundingBox())!.width)).toBe(1);`,
`  const ratioNow = async () => ratio((await img.boundingBox())!.width);
  const widths: number[] = [];
  for (let i = open; i < steps.length; i++) {
    if (i > open) await T(page, 'review-crop-bigger').click();
    await expect.poll(ratioNow, { message: \`the picture reaches step \${i}\` }).toBe(steps[i]); // a wait only: the resize lands after the click
    widths.push(await ratioNow());
  }
  expect(widths).toEqual(steps.slice(open));
  await T(page, 'review-crop-bigger').click();
  await expect.poll(ratioNow, { message: 'Bigger at the last step stays there' }).toBe(steps[steps.length - 1]);
  for (let i = 0; i < 5; i++) await T(page, 'review-crop-smaller').click();
  await expect.poll(ratioNow, { message: 'Smaller reaches 100 percent' }).toBe(1);`],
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
