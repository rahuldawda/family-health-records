#!/usr/bin/env node
// Amendment to three PROTECTED Maestro flows (S5-A11, STORY-014), asked for by design as evidence at 320x640 in both looks: every value opened after the first answer opens at the top, with the answers off screen.
// ADDS assertions only (qa-lead to approve); no line is changed or removed. At each place, before any scroll: wait for the picture (while it loads the page is shorter and "Yes" sits higher), then
// `review-check-title` visible, `review-crop` visible, `review-yes` NOT visible.
// Size: these flows run only through group values_to_check (scripts/ci/run-maestro.sh s5a11_checks), on the 320x640 CI emulator at font scale 1.0. On a larger screen "Yes" may be on screen: the last check does
// not hold there, and Maestro gives a flow no screen size to ask for.
// Left out on purpose: the second "Yes" ("leaving sends the held answer"): steps before Back could let the 8 seconds run out, and the answer would then be sent without leaving proving anything. Also
// the third "Yes" of STORY-014-value-review, after which the app is killed while the answer is still held (SEC-A11-06): more steps there could outlast the 8 seconds. VR-4 has another title.
//
//   node docs/testing/s5-protected-amendments/amend-a11-opens-at-top.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a11-opens-at-top.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const top = `# opens at the top, the answers not on screen (design, 320x640)
- extendedWaitUntil:
    notVisible:
      id: review-crop-loading
    timeout: 60000
- assertVisible:
    id: review-check-title
- assertVisible:
    id: review-crop
- assertNotVisible:
    id: review-yes
`;
const back = `- tapOn:\n    id: review-check-back\n`;

// the step each block goes before; looked for in this order, each after the one before
const files = {
  'e2e/mobile/STORY-014-value-review.yaml': [
    `- assertVisible:\n    id: review-read-name\n- assertNotVisible:\n    id: review-read-name\n`, // after the first Yes
    `- assertVisible:\n    id: review-check-progress\n    text: "\${maestro.copiedText}"\n`, // after Undo
    `- copyTextFrom:\n    id: review-read-name\n`, // opened again after the restart
    `- assertVisible:\n    id: review-read-name\n    text: "\${maestro.copiedText}"\n`, // opened again after the kill
    back, // after "Value changed."
  ],
  'e2e/mobile/STORY-014-value-review-calm.yaml': [back], // after "Skip for now"
  'e2e/mobile/STORY-014-ai-and-rest.yaml': [`- scrollUntilVisible:\n    element:\n      id: review-ai\n`], // after "Carry on" from VR-5
};

const out = [];
for (const [file, anchors] of Object.entries(files)) {
  const text = readFileSync(resolve(root, file), 'utf8');
  if (text.includes('# opens at the top,')) { process.stderr.write(`${file}: already amended. Nothing was changed.\n`); process.exit(1); }
  let done = '';
  let rest = text;
  for (const anchor of anchors) {
    const at = rest.indexOf(anchor);
    if (at < 0) { process.stderr.write(`${file}: step not found (in order): ${JSON.stringify(anchor)}. Nothing was changed.\n`); process.exit(1); }
    done += rest.slice(0, at) + top + anchor;
    rest = rest.slice(at + anchor.length);
  }
  out.push([file, done + rest]);
}
if (check) { process.stdout.write('ok: every step is found, in order\n'); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
