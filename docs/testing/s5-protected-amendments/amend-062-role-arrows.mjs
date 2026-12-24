#!/usr/bin/env node
// Amendment to the PROTECTED spec e2e/web/STORY-062-transfer-ownership.spec.ts, keyboard test of the role dialog (qa-lead, 23 Dec 2026).
// Why: in the role dialog a choice applies at once, so since #168 (RoleSheet `arrowsOnlyFocus`, approved with the radio rows fix 35f18114) an arrow key only moves focus: it must never change anyone's rights.
// The test still expected ArrowUp alone to change the role (CI job 159022622427). It now asserts the stronger rule: ArrowUp moves focus to Member and the stored role is still Viewer after a moment,
// Space chooses it (stored role Member), Escape closes. The title already says "with the arrow keys and Space".
//
//   node docs/testing/s5-protected-amendments/amend-062-role-arrows.mjs --check
//   node docs/testing/s5-protected-amendments/amend-062-role-arrows.mjs
//   node ... --root <dir>     apply to another checkout
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const file = 'e2e/web/STORY-062-transfer-ownership.spec.ts';
const old = `    await page.keyboard.press('ArrowUp'); // radio pattern: arrows move and select
    await expect.poll(() => roleOf(must(fam, 'viewer').userId)).toBe('member');
`;
const next = `    await page.keyboard.press('ArrowUp'); // a role applies at once, so an arrow only moves focus
    await expect(page.getByTestId('role-option-member')).toBeFocused();
    await page.waitForTimeout(1500); // nothing should happen: give a wrong write the time to reach the database
    expect(await roleOf(must(fam, 'viewer').userId), 'an arrow key changes nobody\\'s rights').toBe('viewer');
    await expect(page.getByTestId('role-option-viewer')).toBeChecked();
    await page.keyboard.press('Space');
    await expect.poll(() => roleOf(must(fam, 'viewer').userId)).toBe('member');
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) {
  process.stderr.write(`${file}: the old text occurs ${n} times, not once\nNothing was changed.\n`);
  process.exit(1);
}
if (check) {
  process.stdout.write(`ok: ${file} can be amended (nothing was changed)\n`);
} else {
  writeFileSync(resolve(root, file), text.replace(old, () => next));
  process.stdout.write(`amended: ${file}\n`);
}
