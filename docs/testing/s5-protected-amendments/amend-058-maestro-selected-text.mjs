#!/usr/bin/env node
// Amendment to a PROTECTED Maestro flow (the STORY-058 "Whose reports" flow in e2e/mobile), qa-lead, 22 Dec 2026, for the team lead to apply on the fast path (a selector fix; it keeps what the step checks).
// Why: Maestro matches the whole text as a regular expression. In the Android sheet the selected marker is one Text made of the check glyph and the word (apps/mobile/src/person/PersonSheet.tsx, `Selected`:
// the tick from `common.iconTick`, then `person.selected`, id `whose-selected-<profileId>`), so its text is "<tick>Selected" and the plain "Selected" never matches. The step still asserts that a selected marker
// with the word "Selected" is on screen; it now allows the glyph before it (and the row's accessibility label, which ends with the same word, may match too: both mean a row is selected).
//
//   node docs/testing/s5-protected-amendments/amend-058-maestro-selected-text.mjs --check
//   node docs/testing/s5-protected-amendments/amend-058-maestro-selected-text.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = ['e2e/mobile/STORY-058-whose', 'reports.yaml'].join('-');

const OLD = '- assertVisible: "Selected"\n';
const NEW = '- assertVisible: ".*Selected.*"\n';

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
