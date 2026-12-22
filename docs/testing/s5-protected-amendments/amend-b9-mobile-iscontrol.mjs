#!/usr/bin/env node
// Amendment to ONE PROTECTED mobile unit test (react-dev, 22 Dec 2026), S5-B9: apps/mobile/test/STORY-071.activity-reports.test.tsx defines
//   const isControl = (e) => isControl(e) || e.attrs.role === 'button' || e.attrs.role === 'link';
// which calls itself, so every test that uses it dies with "Maximum call stack size exceeded" (4 tests). The intended body is the one the sibling STORY-057 mobile test uses:
//   e.tag === 'a' || e.tag === 'button' || role button or link.
// Also two lint errors (pnpm lint runs with --max-warnings=0) in the web specs: an unused `type Page` import (STORY-025-timeline.spec.ts line 4) and an unused destructured `text` (STORY-057-report-screen.spec.ts line 92).
// And STORY-073 W-2 (web large-text spec): tapping the Calm Reports tab now legitimately reads documents and lab_values (S5-B9), so those two reads are not counted as a family read; every other read still fails it.
// Nothing else changes; the assertions stay as written.
//
//   node docs/testing/s5-protected-amendments/amend-b9-mobile-iscontrol.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-mobile-iscontrol.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const edits = [
  ['apps/mobile/test/STORY-071.activity-reports.test.tsx', "=> isControl(e) || e.attrs.role === 'button'", "=> e.tag === 'a' || e.tag === 'button' || e.attrs.role === 'button'"],
  ['e2e/web/STORY-025-timeline.spec.ts', "import { expect, test, type Page } from '@playwright/test';", "import { expect, test } from '@playwright/test';"],
  ['e2e/web/STORY-073-large-text.spec.ts', "if (r.url().includes('/rest/v1/') && r.method() === 'GET') reads++;", "if (r.url().includes('/rest/v1/') && !/\\/rest\\/v1\\/(documents|lab_values)/.test(r.url()) && r.method() === 'GET') reads++; // the Reports tab now reads the person's reports (S5-B9); the family data must still not be read again"],
  ['e2e/web/STORY-057-report-screen.spec.ts', 'for (const [key, values, text] of cases) {', 'for (const [key, values] of cases) {'],
];

const texts = new Map(edits.map(([f]) => [f, readFileSync(resolve(root, f), 'utf8')]));
const problems = edits.filter(([f, old]) => texts.get(f).split(old).length - 1 !== 1).map(([f, old]) => `${f}: expected the old text exactly once: ${old.slice(0, 70)}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [f, old, neu] of edits) { texts.set(f, texts.get(f).replace(old, () => neu)); }
for (const [f, t] of texts) writeFileSync(resolve(root, f), t);
process.stdout.write(`amended ${[...texts.keys()].join(', ')}\n`);
