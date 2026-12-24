#!/usr/bin/env node
// Amendment (react-developer, 25 Dec 2026). It CHANGES AN ASSERTION, so it needs the qa-lead. It is pushed unapplied; the team lead applies it.
// The files: the protected web e2e specs of STORY-014 ("zoom on one spot") and STORY-107 ("review frame").
// design-manager-dec23.md section 147: "Part of the row is hidden" keeps its place once shown, until the next value, and while the row is whole it is neither visible nor read out.
// The element therefore stays in the page: "no such element" becomes "not visible", and visibility: hidden (not read out) is asserted (qa-lead's ruling). What a person sees is asserted as before,
// and in the zoom spec that the line is back after "Bigger".
//
//   node docs/testing/s5-protected-amendments/amend-row-line-kept-place.mjs --check
//   node docs/testing/s5-protected-amendments/amend-row-line-kept-place.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ZOOM = 'e2e/web/STORY-014-zoom-one-spot.dev.spec.ts';
const FRAME = 'e2e/web/STORY-107-review-frame.dev.spec.ts';
const changes = [
  [ZOOM, [
    ['(design section 140): the line "Part of the row is hidden" stands under all the buttons, so pressing',
      '(design sections 140 and 147): the line "Part of the row is hidden" stands under what was read, not among the buttons, so pressing'],
    ["await expect(page.getByTestId('review-crop-hidden')).toHaveCount(0);",
      "await expect(page.getByTestId('review-crop-hidden')).toBeHidden();\n    await expect(page.getByTestId('review-crop-hidden')).toHaveCSS('visibility', 'hidden');"],
    ["await expect(bigger).toHaveAttribute('aria-disabled', 'true');",
      "await expect(bigger).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('review-crop-hidden')).toBeVisible();"],
  ]],
  [FRAME, [
    ["return ok && (await page.getByTestId('review-crop-hidden').count()) === (n.out ? 1 : 0);",
      "const line = page.getByTestId('review-crop-hidden');\n        const shown = await line.isVisible();\n" +
      "        const silent = shown || (await line.count()) === 0 || (await line.evaluate((e) => getComputedStyle(e).visibility)) === 'hidden';\n" +
      "        return ok && shown === n.out && silent;"],
  ]],
];
const results = changes.map(([file, edits]) => {
  const path = resolve(import.meta.dirname, '../../..', file);
  let body = readFileSync(path, 'utf8');
  for (const [old, neu] of edits) {
    const n = body.split(old).length - 1;
    if (n !== 1) {
      process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 80)}. Nothing was changed.\n`);
      process.exit(1);
    }
    body = body.replace(old, () => neu);
  }
  return { file, path, body };
});
if (process.argv.includes('--check')) process.stdout.write('ok: every old text found exactly once\n');
else {
  for (const r of results) {
    writeFileSync(r.path, r.body);
    process.stdout.write(`amended ${r.file}\n`);
  }
}
