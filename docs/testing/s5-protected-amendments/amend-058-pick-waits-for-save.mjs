#!/usr/bin/env node
// Amendment to ONE PROTECTED e2e helper (team lead, fast path: a wait only, no assertion changed, 28 Dec 2026).
// pickPerson waited only for the button text, which the app changes at once, before `set_my_person_choice` is answered. A test
// that then opens a new address can cancel that save, so the new page rightly shows the own person: STORY-014 AC-7 "a Member on
// another person" failed that way (PR #189, job 161411048370), and STORY-058 "no flash" before it (amend-058-wait-choice-saved.mjs
// fixed that one test only). The helper now also waits until the save has ended, answered or failed, so every test that uses it is safe.
// The app sends the save on every pick, also of the person already shown (apps/web/src/person/PersonBar.tsx, person-choice.ts `pick`).
//
//   node docs/testing/s5-protected-amendments/amend-058-pick-waits-for-save.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-pick-waits-for-save.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/support/person.ts';
const edits = [
  ["import { expect, type Page } from '@playwright/test';", "import { expect, type Page, type Request } from '@playwright/test';"],
  [[
    '/** Picks a person in the open sheet and waits for the sheet to close and the button to show the new name. */',
    'export async function pickPerson(page: Page, profileId: string, name: string): Promise<void> {',
    '  await page.getByTestId(`whose-row-${profileId}`).click();',
    "  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);",
    "  await expect(page.getByTestId('whose-button')).toContainText(`Showing: ${name}`);",
    '}',
  ].join('\n'), [
    "const isChoiceSave = (r: Request): boolean => r.method() === 'POST' && r.url().includes('/rest/v1/rpc/set_my_person_choice');",
    '/**',
    ' * Picks a person in the open sheet and waits for the sheet to close, the button to show the new name, and the save of the choice to end (answered or failed).',
    ' * The button changes before the save is answered: a test that opened a new address at once could cancel the save and see the earlier person again.',
    ' */',
    'export async function pickPerson(page: Page, profileId: string, name: string): Promise<void> {',
    "  const saveEnded = Promise.race([page.waitForEvent('requestfinished', isChoiceSave), page.waitForEvent('requestfailed', isChoiceSave)]);",
    '  saveEnded.catch(() => undefined); // a failure before the await below is reported there, or by the step that failed first',
    '  await page.getByTestId(`whose-row-${profileId}`).click();',
    "  await expect(page.getByTestId('whose-sheet')).toHaveCount(0);",
    "  await expect(page.getByTestId('whose-button')).toContainText(`Showing: ${name}`);",
    '  await saveEnded;',
    '}',
  ].join('\n')],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [old, neu] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => neu);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
