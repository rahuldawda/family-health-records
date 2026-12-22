#!/usr/bin/env node
// Amendment to TWO PROTECTED Maestro flows (androidqa, 22 Dec 2026), S5-A7 on the merged tree, for qa-lead approval: STORY-080-signout-wipe-a.yaml and -b.yaml tap `signout-button` on Home as soon as Home is up.
// Run on b0ab5a5 (job 157457335288): the tap "completed" (Maestro aimed at the button's centre, (160, 492), bounds [16,464][304,520]) but the screen afterwards held the "Add a report" sheet (upload-sheet), not the
// sign-in screen. Since S5-A7 Home has the pinned "Add a report" button (AddReportFab, position absolute, bottom right, drawn after the scroll content): on the 320x640 screen with the tab bar and font scale 1.3 it
// is drawn over the lower part of the unscrolled Home, on top of "Sign out", so the tap opened the sheet. The app reserves room for the button only when Home is scrolled to its end (HomeScreen.tsx, the bottom
// padding `pinned`), so the flows scroll to the end first. `scrollUntilVisible` is no use (Sign out is already "visible"), so it is a plain `scroll`. Nothing else changes.
// STORY-067-accept-invite.yaml also taps signout-button on Home; it passed on this tree and is left alone.
//
//   node docs/testing/s5-protected-amendments/amend-a7-signout-clear-of-fab.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-signout-clear-of-fab.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const note = '# the pinned "Add a report" button covers the lower part of Home until it is scrolled to its end: scroll first, then tap\n- scroll\n';
const edits = [
  ['e2e/mobile/STORY-080-signout-wipe-a.yaml', '- assertVisible:\n    id: home-title\n- tapOn:\n    id: signout-button\n', `- assertVisible:\n    id: home-title\n${note}- tapOn:\n    id: signout-button\n`],
  ['e2e/mobile/STORY-080-signout-wipe-b.yaml', '    timeout: 20000\n- tapOn:\n    id: signout-button\n', `    timeout: 20000\n${note}- tapOn:\n    id: signout-button\n`],
];

const texts = new Map(edits.map(([file]) => [file, readFileSync(resolve(root, file), 'utf8')]));
const problems = edits.map(([file, old]) => [file, old, texts.get(file).split(old).length - 1]).filter(([, , n]) => n !== 1).map(([file, old, n]) => `${file}: expected the old text exactly once, found ${n}: ${old.split('\n')[0]}`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, old, neu] of edits) writeFileSync(resolve(root, file), texts.get(file).replace(old, () => neu));
process.stdout.write(`amended ${edits.map(([f]) => f).join(', ')}\n`);
