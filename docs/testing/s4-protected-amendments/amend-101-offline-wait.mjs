#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-101 AC9 offline), team-lead fast path: adds a wait on a real readiness signal only.
// The test switched the browser offline right after `open(page, nani)`, which raced the person page's own data requests
// (family rows, recorded profiles, withdrawn list), so `person-withdraw` sometimes never rendered. It now waits for the
// Withdraw button to be visible (the page has loaded) before going offline. No assertion, expected value or name changes.
//
//   node docs/testing/s4-protected-amendments/amend-101-offline-wait.mjs --check
//   node docs/testing/s4-protected-amendments/amend-101-offline-wait.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-101-withdraw-consent.spec.ts';
const old = "    await open(page, nani);\n    await context.setOffline(true);\n    await page.evaluate(() => window.dispatchEvent(new Event('offline')));\n    await expect(page.getByTestId('person-withdraw')).toHaveAttribute('aria-disabled', 'true');";
const neu = "    await open(page, nani);\n    await expect(page.getByTestId('person-withdraw')).toBeVisible(); // loaded before going offline (readiness wait)\n    await context.setOffline(true);\n    await page.evaluate(() => window.dispatchEvent(new Event('offline')));\n    await expect(page.getByTestId('person-withdraw')).toHaveAttribute('aria-disabled', 'true');";

let text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
