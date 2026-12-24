#!/usr/bin/env node
// Amendment for STORY-014, design section 157 (developer; waits only, fast path). "Yes", "No" and "More" become usable 700 ms after the value and its picture stand still, so a test that presses or
// measures them at once must wait until they are on. No assertion changes. Two web specs failed for this alone (More pressed by Enter while off; the "No" border read while off); the three
// Android flows press with `tapOn` after a scroll, which does nothing on a button that is still off.
//
//   node docs/testing/s5-protected-amendments/amend-answers-settle-waits.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-answers-settle-waits.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const WHY = "// the answers come on 700 ms after the value and its picture stand still (design 157)";
/** A flow's tap on an answer, with the wait for it to be on put before it. `times`: how often the flow taps it. */
const tap = (file, id, times) => {
  const press = `- tapOn:\n    id: ${id}\n`;
  return { file, times, old: press, put: `- extendedWaitUntil:\n    visible:\n      id: ${id}\n      enabled: true\n    timeout: 15000\n${press}` };
};
const spec = (file, old, wait) => ({ file, times: 1, old, put: `${wait}${old}` });

const CHANGES = [
  spec('e2e/web/STORY-014-value-review.spec.ts', "  await more.focus(); await page.keyboard.press('Enter');\n", `  await expect(more).not.toHaveAttribute('aria-disabled', 'true'); ${WHY}\n`),
  spec('e2e/web/STORY-107-value-rows.spec.ts', "    expect(await page.getByTestId('review-no').evaluate((e) => getComputedStyle(e).borderTopWidth)).toBe('2px');\n", `    await expect(page.getByTestId('review-no')).not.toHaveAttribute('aria-disabled', 'true'); ${WHY}\n`),
  tap('e2e/mobile/STORY-014-value-review.yaml', 'review-yes', 3),
  tap('e2e/mobile/STORY-014-value-review.yaml', 'review-no', 1),
  tap('e2e/mobile/STORY-014-value-review-calm.yaml', 'review-more', 1),
  tap('e2e/mobile/STORY-014-ai-and-rest.yaml', 'review-yes', 1),
];

const texts = new Map();
let done = 0;
for (const c of CHANGES) {
  const path = resolve(root, c.file);
  const text = texts.get(path) ?? readFileSync(path, 'utf8');
  if (text.split(c.put).length - 1 === c.times) { done += 1; texts.set(path, text); continue; }
  const found = text.split(c.old).length - 1;
  if (found !== c.times) { process.stderr.write(`${c.file}: expected the old text ${c.times} time(s), found it ${found} times\n`); process.exit(1); }
  texts.set(path, text.split(c.old).join(c.put));
}
if (done === CHANGES.length) { process.stdout.write('already applied\n'); process.exit(0); }
for (const [path, text] of texts) {
  if (!check) writeFileSync(path, text);
  process.stdout.write(`${check ? 'would change' : 'changed'} ${path.slice(root.length + 1)}\n`);
}
