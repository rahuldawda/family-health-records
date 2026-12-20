#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-068 offline leave), team-lead fast path: selector scoping only.
// Since main gained the shared offline banner ("Offline. This page needs a connection."), `getByText('Needs a connection')`
// matched two elements (case-insensitive substring), so Playwright's strict mode refused it. The locator now matches the
// exact text "Needs a connection", the reason line under the Leave button. No assertion, expected value or name changes.
//
//   node docs/testing/s4-protected-amendments/amend-068-offline-scope.mjs --check
//   node docs/testing/s4-protected-amendments/amend-068-offline-scope.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-068-leave-group.spec.ts';
const old = "    await expect(page.getByTestId('leave-confirm')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByText('Needs a connection')).toBeVisible();";
const neu = "    await expect(page.getByTestId('leave-confirm')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByText('Needs a connection', { exact: true })).toBeVisible(); // exact: the shared offline banner also contains the words";

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
