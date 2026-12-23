#!/usr/bin/env node
// Amendment to a PROTECTED spec (S5-A11, e2e/web/STORY-014-value-review.spec.ts, "Yes is at most 7 Tab presses"), proposed by react-developer, 23 Dec 2026, PR #125 (job 158269244658, WebKit only). NEEDS THE QA-LEAD'S OK: it changes where the
// count starts. The limit of 7 and the assertion are unchanged.
// Why: the test blurred the focused title and pressed Tab. Where Tab goes after blur() differs by engine: WebKit restarts at the top of the document (Document::setFocusedElement(nullptr) clears the sequential focus starting point), so it counts the skip
// link and Back too and Yes is the 8th press; Chromium does not restart there (measured on the same build: Yes on the 5th press after the blur, the 8th from the top of the document, the 6th from the title). The test now starts where a keyboard user starts:
// the focus on the title on arrival (docs/design/web/value-review.md, "Keyboard flow and focus order": h1, page region, four buttons, ..., Yes; 7 presses at most).
// Open for design-manager and qa-lead: from the very top of the page Yes is the 8th press in every engine, because the Back button is a stop that the contract's 1280 order (S5-A11.md, section 9) does not list.
//
//   node docs/testing/s5-protected-amendments/amend-a11-tab-start.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-tab-start.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-014-value-review.spec.ts';
const old = "  await page.evaluate(() => { (document.activeElement as HTMLElement | null)?.blur(); window.scrollTo(0, 0); });\n  expect(await tabsTo(page, 'review-yes', 7)).toBeGreaterThan(0);\n";
const neu = "  // start where a keyboard user starts, the focus on the title on arrival: after a blur() each engine restarts Tab at a different place\n" +
  "  await expect(T(page, 'review-check-title')).toBeFocused();\n" +
  "  await page.evaluate(() => { window.scrollTo(0, 0); });\n  expect(await tabsTo(page, 'review-yes', 7)).toBeGreaterThan(0);\n";
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
