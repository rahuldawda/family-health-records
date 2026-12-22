#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (androidqa, 22 Dec 2026), S5-A7, for qa-lead approval: e2e/mobile/STORY-001-upload-photos.yaml selects the three photos by file name. Run 157356401648 (28afc75): the
// system picker (DocumentsUI, API 36) lists the three pushed photos ("Images in Downloads") as a GRID OF THUMBNAILS; the dump of the screen holds three `com.google.android.documentsui:id/thumbnail` nodes and no
// name text at all, so `tapOn: "fhr-photo-1.jpg"` cannot match. The step now selects the three thumbnails by position: a long press on the first (it starts the selection in every picker mode), then a tap on
// the second and the third. The harness (scripts/ci/s5a7-checks.sh) leaves exactly these three images in Downloads, so positions 0 to 2 are the three photos; the picked order is the list order, and the flow
// still moves page 3 up one place and checks what it checked before (the device check `rows` counts one document of three pages; it does not compare the order of the pages with the file names).
//
//   node docs/testing/s5-protected-amendments/amend-a7-photos-by-position.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-photos-by-position.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-001-upload-photos.yaml';
const old = '- tapOn: "fhr-photo-1.jpg"\n- tapOn: "fhr-photo-2.jpg"\n- tapOn: "fhr-photo-3.jpg"\n';
const neu = `# the picker shows the three photos as thumbnails with no name text: select them by position (the first by a long press, which starts the selection in any mode)
- extendedWaitUntil:
    visible:
      id: "com.google.android.documentsui:id/thumbnail"
    timeout: 15000
- longPressOn:
    id: "com.google.android.documentsui:id/thumbnail"
    index: 0
- tapOn:
    id: "com.google.android.documentsui:id/thumbnail"
    index: 1
- tapOn:
    id: "com.google.android.documentsui:id/thumbnail"
    index: 2
`;

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
