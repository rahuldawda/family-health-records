#!/usr/bin/env node
// Amendment for STORY-011 on Android: one check is added, none is changed or removed (qa-lead review, 31 Dec 2026).
// After Cancel on the check screen the app now says "The report was not saved." (docs/design/contracts/UPLOAD-LEAVE.md, part A). The note stays 8 seconds, so it is looked for before "Add a report".
//
//   node docs/testing/s5-protected-amendments/amend-s011-not-saved-note.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-s011-not-saved-note.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/mobile/STORY-011-metadata-cancel.yaml';
const FROM = `- tapOn:
    id: upload-cancel
- extendedWaitUntil:
    visible:
      id: add-report
    timeout: 20000
`;
const TO = `- tapOn:
    id: upload-cancel
# the note stays 8 seconds, so it comes first
- extendedWaitUntil:
    visible:
      id: upload-not-saved
      text: The report was not saved\\.
    timeout: 20000
- extendedWaitUntil:
    visible:
      id: add-report
    timeout: 20000
`;

const before = readFileSync(resolve(root, FILE), 'utf8');
if (before.includes(TO)) { process.stdout.write('already applied\n'); process.exit(0); }
const found = before.split(FROM).length - 1;
if (found !== 1) { process.stderr.write(`${FILE}: expected the old text once, found it ${found} times\n`); process.exit(1); }
if (!check) writeFileSync(resolve(root, FILE), before.replace(FROM, () => TO));
process.stdout.write(`${check ? 'would change' : 'changed'} ${FILE}\n`);
