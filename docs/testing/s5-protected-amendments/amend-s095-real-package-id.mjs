#!/usr/bin/env node
// STORY-095 AC1: OD-022 is closed (OD-043), so the resolved config holds the real package id, not the placeholder. An assertion changes: the qa-lead decides.
// The Maestro flows keep dev.fhr.app: they run the test build (package-id.ts, STORY-085.e2e-identity and STORY-095.release-package-id).
// Usage: node docs/testing/s5-protected-amendments/amend-s095-real-package-id.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const file = resolve(import.meta.dirname, '../../../apps/mobile/test/STORY-095.target-sdk.test.ts');
const edits = [[
  `  it('STORY-095 AC1 the Android package is the placeholder dev.fhr.app that the Maestro flows use (OD-022 open)', () => {
    expect(exp.android?.package).toBe('dev.fhr.app');
  });`,
  `  it('STORY-095 AC1 the Android package of the release build is the real id (OD-043)', () => {
    expect(exp.android?.package).toBe('in.rahuldawda.familyhealth');
  });`,
]];

let text = readFileSync(file, 'utf8');
for (const [from, to] of edits) {
  if (text.split(from).length !== 2) { process.stderr.write(`amend-s095-real-package-id: the old text is not found exactly once; nothing written:\n${from}` + "\n"); process.exit(1); }
  text = text.replace(from, () => to);
}
if (process.argv.includes('--check')) process.stdout.write('amend-s095-real-package-id: applies cleanly\n');
else { writeFileSync(file, text); process.stdout.write('amend-s095-real-package-id: applied\n'); }
