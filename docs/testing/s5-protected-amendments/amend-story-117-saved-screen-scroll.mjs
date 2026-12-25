#!/usr/bin/env node
// A SCROLL in one PROTECTED Android flow (STORY-117, 25 Dec 2026; fast path: no assertion changes).
//   e2e/mobile/STORY-007-page-removal.yaml: with values going into Trends without a check, the saved screen (UP-9) has one paragraph more above the removed-pages line
//   (fx18: 5 of its 6 values are accepted and 1 waits), so at 320x640 that line can start below the fold. The flow now scrolls to it before asserting it.
//
//   node docs/testing/s5-protected-amendments/amend-story-117-saved-screen-scroll.mjs --check
//   node docs/testing/s5-protected-amendments/amend-story-117-saved-screen-scroll.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../../..');

export const EDITS = {
  'e2e/mobile/STORY-007-page-removal.yaml': [
    [
      `      id: upload-saved
    timeout: 60000
- assertVisible:
    id: upload-removed-pages
`,
      `      id: upload-saved
    timeout: 60000
- runFlow:
    file: subflows/scroll-to.yaml
    env:
      ID: upload-removed-pages
- assertVisible:
    id: upload-removed-pages
`,
    ],
  ],
};

/** The new text of each file; throws on the first old text not found exactly once. */
export function amended(root = ROOT) {
  return Object.fromEntries(Object.entries(EDITS).map(([file, edits]) => {
    let text = readFileSync(resolve(root, file), 'utf8');
    for (const [from, to] of edits) {
      const n = text.split(from).length - 1;
      if (n !== 1) throw new Error(`${file}: expected the old text exactly once, found ${n}: ${from.slice(0, 60)}`);
      text = text.replace(from, () => to);
    }
    return [file, text];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let files;
  try { files = amended(); } catch (e) { process.stderr.write(`${e.message}\nNothing was changed.\n`); process.exit(1); }
  if (process.argv.includes('--check')) { process.stdout.write(`ok: ${Object.values(EDITS).flat().length} old texts, each found exactly once\n`); process.exit(0); }
  for (const [file, text] of Object.entries(files)) { writeFileSync(resolve(ROOT, file), text); process.stdout.write(`amended ${file}\n`); }
}
