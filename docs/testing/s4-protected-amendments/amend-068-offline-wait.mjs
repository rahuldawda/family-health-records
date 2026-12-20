#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-068 offline leave), team-lead fast path: adds a wait on a real readiness signal only.
// The test switched the browser offline straight after clicking "Leave the family", before the leave page had loaded its
// data, so the page showed its load-failed state and `leave-confirm` never rendered. It now waits for the confirm button
// to be visible (the page has loaded) before going offline. No assertion, expected value or name changes.
//
//   node docs/testing/s4-protected-amendments/amend-068-offline-wait.mjs --check
//   node docs/testing/s4-protected-amendments/amend-068-offline-wait.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-068-leave-group.spec.ts';
const old = "    await page.getByTestId('family-leave').click();\n    await context.setOffline(true);\n    await page.evaluate(() => window.dispatchEvent(new Event('offline')));\n    await expect(page.getByTestId('leave-confirm')).toHaveAttribute('aria-disabled', 'true');";
const neu = "    await page.getByTestId('family-leave').click();\n    await expect(page.getByTestId('leave-confirm')).toBeVisible(); // loaded before going offline (readiness wait)\n    await context.setOffline(true);\n    await page.evaluate(() => window.dispatchEvent(new Event('offline')));\n    await expect(page.getByTestId('leave-confirm')).toHaveAttribute('aria-disabled', 'true');";

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
