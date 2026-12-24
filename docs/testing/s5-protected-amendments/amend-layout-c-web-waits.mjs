#!/usr/bin/env node
// Layout C, web: a wait fix (web-qa). No assertion changes.
// STORY-073-large-text "the last line of the page ends above the bar" scrolled to the end while Calm Home was still loading; the page then grew by 45 px and the
// last line sat 30 px under the bar. With the content there, the gap is 15 px. The test now waits for the content before it scrolls.
//
//   node docs/testing/s5-protected-amendments/amend-layout-c-web-waits.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-layout-c-web-waits.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/web/STORY-073-large-text.spec.ts';
const FROM = "    expect(await modeOf(page)).toBe('bar');\n    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));\n";
const TO = "    expect(await modeOf(page)).toBe('bar');\n    // the summary and \"Add a report\" arrive with later reads and make the page longer: wait for them before scrolling to its end\n"
  + "    await expect(page.getByTestId('summary-loading')).toHaveCount(0);\n    await expect(page.getByTestId('add-report')).toBeVisible();\n"
  + "    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));\n";

const src = readFileSync(resolve(root, FILE), 'utf8');
const n = src.split(FROM).length - 1;
if (n !== 1) { process.stderr.write(`${FILE}: expected the old text 1 time, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found once\n'); process.exit(0); }
writeFileSync(resolve(root, FILE), src.replace(FROM, TO));
process.stdout.write(`amended ${FILE}\n`);
