#!/usr/bin/env node
// S5-B8 COPY of amend-a7-home-scroll-to-controls.mjs (S5-A7 branch), which skips the flows this branch does not have. Job 157713918548 (PR #114, 111da8c): STORY-067 reaches home-title and then
// "Element not found: signout-button"; the screen dump holds signout-button, so it is below the fold (B8's Summary and Home links lengthen Home); the flow must scroll to it. Not applied.
// Amendment to PROTECTED (and some unprotected) Maestro flows (androidqa, 22 Dec 2026), S5-A7, requested by the team lead; the qa-lead approves it (selector/scroll only, no assertion changes).
// Why: since 1871b90 Home's scroll area ends above the pinned "Add a report" button (fabReserve), and Home holds more (person bar, offline reason line, footer). On the 320x640 CI screen the Home controls
// `settings-open` and `signout-button` (in that order, after the emergency card and the pages card) can sit below the fold, where Maestro does not count them as visible. Run ebb1bf2 (job 157503969481):
// STORY-067 "Element not found: Id matching regex: signout-button". The app is right (no control is under the button any more); the flows must scroll to the control before tapping it.
// Each Home tap on one of the two ids gets `scrollUntilVisible` (DOWN, 20 s) in front of it. It returns at once when the control is already visible, so no flow gets slower or weaker; every
// assertion stays. Not touched: signout-button taps on the Settings screen (STORY-068 owner and member, STORY-090: they already scroll), and settings-open in the Calm shell flows (STORY-072, 073: it is
// in the Calm header, not in the scrolling Home). Files and the number of taps changed:
//   Home sign out:   STORY-067-accept-invite 1, STORY-080-signout-wipe-a 1, STORY-080-signout-wipe-b 1
//   Home settings:   STORY-078-app-lock 2, STORY-078-lock-after-5-min 1, STORY-051-locked-deeplink 1, STORY-090-disclaimer-onboarding 2, STORY-068-font-scale-leave-page 1,
//                    STORY-068-font-scale-settings-owner 1, STORY-068-font-scale-settings-member 1, STORY-087-font-scale-export 1, STORY-001-lock-across-picker 1 (the last five are not protected)
//
//   node docs/testing/s5-protected-amendments/amend-a7-home-scroll-to-controls.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a7-home-scroll-to-controls.mjs
//   node ... --root <dir>     apply to another checkout (a scratch copy)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

const plan = [
  ['STORY-067-accept-invite', 'signout-button', 1],
  ['STORY-080-signout-wipe-a', 'signout-button', 1],
  ['STORY-080-signout-wipe-b', 'signout-button', 1],
  ['STORY-078-app-lock', 'settings-open', 2],
  ['STORY-078-lock-after-5-min', 'settings-open', 1],
  ['STORY-051-locked-deeplink', 'settings-open', 1],
  ['STORY-090-disclaimer-onboarding', 'settings-open', 2],
  ['STORY-068-font-scale-leave-page', 'settings-open', 1],
  ['STORY-068-font-scale-settings-owner', 'settings-open', 1],
  ['STORY-068-font-scale-settings-member', 'settings-open', 1],
  ['STORY-087-font-scale-export', 'settings-open', 1],
  ['STORY-001-lock-across-picker', 'settings-open', 1],
];
const problems = [];
const out = [];
for (const [name, id, want] of plan) {
  const file = `e2e/mobile/${name}.yaml`;
  if (!existsSync(resolve(root, file))) continue; // this branch does not have every flow (the copy of amend-a7-home-scroll-to-controls for the S5-B8 branch)
  const text = readFileSync(resolve(root, file), 'utf8');
  const re = new RegExp(`^( *)- tapOn:\\n\\1    id: ${id}\\n`, 'gm');
  const n = (text.match(re) || []).length;
  if (n !== want) { problems.push(`${file}: expected ${want} tap(s) on ${id}, found ${n}`); continue; }
  const neu = text.replace(re, (m, ind) => `${ind}- scrollUntilVisible:\n${ind}    element:\n${ind}      id: ${id}\n${ind}    direction: DOWN\n${ind}    timeout: 20000\n${m}`);
  out.push([file, neu]);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every tap is found the expected number of times\n'); process.exit(0); }
for (const [file, neu] of out) writeFileSync(resolve(root, file), neu);
process.stdout.write(`amended ${out.map(([f]) => f).join(', ')}\n`);
