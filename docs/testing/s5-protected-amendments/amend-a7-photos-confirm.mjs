#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 22 Dec 2026), S5-A7, for qa-lead approval: e2e/mobile/STORY-001-upload-photos.yaml confirms the multi-select in the system picker (DocumentsUI)
// with `tapOn: "Add"`. The label of DocumentsUI's confirm button on API 36 is not known to us (Add, Open, Select or Done, depending on the picker's mode), and no resource id of it is known with
// confidence, so the step matches the label by a regex of the four and is retried (up to 3 times, Maestro's limit) until the app's own page list (`upload-pages`) is up. Everything the flow checks after it
// (upload-pages, upload-page-1 to 3, the order, the saved document) stays as it is.
//
//   node docs/testing/s5-protected-amendments/amend-a7-photos-confirm.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-photos-confirm.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-001-upload-photos.yaml';
const old = '- tapOn: "fhr-photo-3.jpg"\n- tapOn: "Add"\n';
const neu = `- tapOn: "fhr-photo-3.jpg"
# the picker's confirm button: its label differs by mode, so a regex of the labels, retried until the app's page list is up
- retry:
    maxRetries: 3
    commands:
      - tapOn:
          text: "(Add|Open|Select|Done)"
      - extendedWaitUntil:
          visible:
            id: upload-pages
          timeout: 10000
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
