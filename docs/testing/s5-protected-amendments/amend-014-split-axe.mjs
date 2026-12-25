#!/usr/bin/env node
// Amendment for a STORY-014 test that does too much for one 30 s budget (qa-lead, 25 Dec 2026). NO ASSERTION CHANGES, no time limit changes. A split, as for STORY-096.
// One test per look did 13 axe scans at three widths; at a load of about 40 it ran out of its 30 s in both looks. It is now one test per look and width (4 scans each) and one for forced colours.
// The forced-colours check keeps the width it ran at before (the last of VIEWPORTS). 2 tests become 8.
//
//   node docs/testing/s5-protected-amendments/amend-014-split-axe.mjs --check
//   node docs/testing/s5-protected-amendments/amend-014-split-axe.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const FILE = 'e2e/web/STORY-014-value-review.spec.ts';
const CALM = "    if (mode === 'calm') { await db().exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${w.fam.owner.userId}'`); }\n";
const SIGN_IN = "    await signInAs(page, 'owner');\n";
const SIZES = "    const big = mode === 'calm' ? 64 : 56; const small = mode === 'calm' ? 64 : 48;\n";
const deeper = (lines) => lines.replace(/^/gm, '  ').replace(/ {2}$/, '');
const RULES = 'no violation, rows 72, buttons 56 (Calm 64), small controls 48 (Calm 64), status in icon and words';
const LAST_OF_LOOP = "      await expectBox(T(page, 'unreadable-save'), big, `Save value ${vp.name} ${mode}`);\n";

const edits = [
  [
    "  test(`STORY-014 AC-1 axe on VR-1, VR-2, VR-3 open, VR-4, VR-5 and the targets at 360, 768 and 1280 in ${mode}: " + RULES + "`, async ({ page }) => {\n"
      + CALM + SIGN_IN + SIZES + "    for (const vp of VIEWPORTS) {\n",
    "  for (const vp of VIEWPORTS) {\n"
      + "    test(`STORY-014 AC-1 axe on VR-1, VR-2, VR-3 open, VR-4 and the targets at ${vp.width} in ${mode}: " + RULES + "`, async ({ page }) => {\n"
      + deeper(CALM + SIGN_IN + SIZES),
  ],
  [
    LAST_OF_LOOP + "    }\n    // forced colours keep the frame, the chips and the status visible\n",
    LAST_OF_LOOP + "    });\n  }\n"
      + "  test(`STORY-014 AC-1 axe on VR-5 in forced colours in ${mode}: no violation, the chips and the status visible`, async ({ page }) => {\n"
      + CALM + SIGN_IN
      + "    const vp = VIEWPORTS[VIEWPORTS.length - 1]!;\n    await page.setViewportSize({ width: vp.width, height: vp.height });\n"
      + "    // forced colours keep the frame, the chips and the status visible\n",
  ],
];

let text = readFileSync(resolve(root, FILE), 'utf8');
for (const [old, next] of edits) {
  const n = text.split(old).length - 1;
  if (n !== 1) { process.stderr.write(`${FILE}: an old text occurs ${n} times, not once\nNothing was changed.\n`); process.exit(1); }
  text = text.replace(old, () => next);
}
if (!check) writeFileSync(resolve(root, FILE), text);
process.stdout.write(`${check ? 'ok' : 'amended'}: ${FILE}\n${check ? 'nothing was changed\n' : ''}`);
