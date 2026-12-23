#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-089 AC3, AC8), team lead fast path: scroll only (23 Dec 2026).
// Cause (main 3e3f6856, job 158972517858, 320x640 Calm at 200% font): "Download" was 34 px high on the last rows of the screen (y 606 to 640). Maestro counts
// the clipped element as fully visible, so the scroll stopped there and the tap at y 623 went to the system's navigation area: nothing opened. Both buttons
// are now scrolled towards the middle before they are pressed. No assertion changes.
//
//   node docs/testing/s5-protected-amendments/amend-089-center-buttons.mjs --check
//   node docs/testing/s5-protected-amendments/amend-089-center-buttons.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-089-update-available.yaml';
let text = readFileSync(resolve(root, file), 'utf8');
for (const id of ['update-download', 'update-dismiss']) {
  const old = `      id: ${id}\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: ${id}\n`;
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text for ${id} exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => old.replace('    timeout: 20000\n', '    timeout: 20000\n    centerElement: true # not on the edge of the screen, where the tap is lost\n'));
}
if (check) { process.stdout.write('ok: both scrolls are found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
