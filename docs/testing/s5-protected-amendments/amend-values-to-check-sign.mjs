#!/usr/bin/env node
// Amendment (react-developer, 23 Dec 2026). It CHANGES AN ASSERTION, so it needs the qa-lead. It is pushed unapplied; the team lead applies it.
// The file: the protected web component test of "Values to check" (STORY-014, value review).
// design-manager-dec23.md section 115 (team lead: yes): "Change this value" (VR-3) has a third control, `review-change-sign` ("Sign before the number"), between the number and the unit.
// The test lists the form controls of the dialog to show that there is no range field. It still does: the list stays exact, and gains only the sign.
//
//   node docs/testing/s5-protected-amendments/amend-values-to-check-sign.mjs --check
//   node docs/testing/s5-protected-amendments/amend-values-to-check-sign.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = 'apps/web/test/STORY-014.value-review.test.tsx';
const path = resolve(import.meta.dirname, '../../..', file);
const old = "expect(inputs.map((i) => i.attrs.id)).toEqual(['review-change-value', 'review-change-unit']);";
const neu = "expect(inputs.map((i) => i.attrs.id)).toEqual(['review-change-value', 'review-change-sign', 'review-change-unit']);";
const body = readFileSync(path, 'utf8');
const n = body.split(old).length - 1;
if (n !== 1) {
  process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`);
  process.exit(1);
}
if (process.argv.includes('--check')) process.stdout.write('ok: the old text found exactly once\n');
else {
  writeFileSync(path, body.replace(old, () => neu));
  process.stdout.write(`amended ${file}\n`);
}
