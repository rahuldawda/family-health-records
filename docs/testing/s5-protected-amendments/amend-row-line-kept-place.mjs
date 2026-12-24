#!/usr/bin/env node
// Amendment (react-developer, 25 Dec 2026). It CHANGES AN ASSERTION, so it needs the qa-lead. It is pushed unapplied; the team lead applies it.
// The files: the protected web e2e specs of STORY-014 ("zoom on one spot") and STORY-107 ("review frame").
// design-manager-dec23.md section 147: "Part of the row is hidden" keeps its place once shown, until the next value, and while the row is whole it is neither visible nor read out.
// The element therefore stays in the page: "no such element" becomes "not visible". What a person sees is asserted as before.
//
//   node docs/testing/s5-protected-amendments/amend-row-line-kept-place.mjs --check
//   node docs/testing/s5-protected-amendments/amend-row-line-kept-place.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const changes = [
  ['e2e/web/STORY-014-zoom-one-spot.dev.spec.ts',
    "await expect(page.getByTestId('review-crop-hidden')).toHaveCount(0);",
    "await expect(page.getByTestId('review-crop-hidden')).toBeHidden();"],
  ['e2e/web/STORY-107-review-frame.dev.spec.ts',
    "return ok && (await page.getByTestId('review-crop-hidden').count()) === (n.out ? 1 : 0);",
    "return ok && (await page.getByTestId('review-crop-hidden').isVisible()) === n.out;"],
];
const results = changes.map(([file, old, neu]) => {
  const path = resolve(import.meta.dirname, '../../..', file);
  const body = readFileSync(path, 'utf8');
  const n = body.split(old).length - 1;
  if (n !== 1) {
    process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 80)}. Nothing was changed.\n`);
    process.exit(1);
  }
  return { file, path, body: body.replace(old, () => neu) };
});
if (process.argv.includes('--check')) process.stdout.write('ok: every old text found exactly once\n');
else {
  for (const r of results) {
    writeFileSync(r.path, r.body);
    process.stdout.write(`amended ${r.file}\n`);
  }
}
