#!/usr/bin/env node
// Amendment to three PROTECTED Maestro flows (STORY-067 accept an invite, STORY-065 handover, STORY-065 handover under 18; e2e/mobile), qa-lead, 22 Dec 2026, for the team lead to apply on the fast path
// (a wait for readiness; no assertion is changed or removed).
// Why: CI run 50961837219 (android job, 5cc8560): STORY-067 failed its FIRST step, `scrollUntilVisible ".*This invite can't be used.*"`. The screen dump after the failure is the SIGN-IN screen: the invite link
// that the flow opened 1.0 s after `launchApp clearState` (the app had been displayed 0.9 s earlier, still booting) was never acted on. On main the same flow passed (35 s), so it is a timing race the flow always
// had; the S5-B5 build changed the boot time enough to lose it. The STORY-091 flow, which passed in the same run, does it right: it waits for `signin-google` (the app has booted) before `openLink`. The same
// comment is in subflows/sign-in-as.yaml: "the app has booted when the sign-in screen is drawn; only then does the link act at once". The three flows below open a link straight after the clear-state launch with no
// such wait; they now wait for `signin-google` first, exactly as STORY-091 does. (design-screens.yaml and the other link flows already wait.)
// If this does not cure it, the app drops a link that arrives during boot: that is then an app bug for the react-developer (AppRoot link handling), not a test matter.
//
//   node docs/testing/s5-protected-amendments/amend-067-065-wait-for-signin-before-link.mjs --check
//   node docs/testing/s5-protected-amendments/amend-067-065-wait-for-signin-before-link.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const WAIT = '- extendedWaitUntil:\n    visible:\n      id: signin-google\n    timeout: 30000\n';
const edits = [
  {
    file: 'e2e/mobile/STORY-067-accept-invite.yaml',
    old: '- launchApp:\n    clearState: true\n# a used link: one generic screen, nothing created\n- openLink: ${USED_INVITE_LINK}\n',
    new: `- launchApp:\n    clearState: true\n# the app has booted when the sign-in screen is drawn; a link opened during boot is lost (as STORY-091 does)\n${WAIT}# a used link: one generic screen, nothing created\n- openLink: \${USED_INVITE_LINK}\n`,
  },
  {
    file: 'e2e/mobile/STORY-065-handover.yaml',
    old: '- launchApp:\n    clearState: true\n- openLink: ${HANDOVER_LINK}\n',
    new: `- launchApp:\n    clearState: true\n# the app has booted when the sign-in screen is drawn; a link opened during boot is lost (as STORY-091 does)\n${WAIT}- openLink: \${HANDOVER_LINK}\n`,
  },
  {
    file: 'e2e/mobile/STORY-065-handover-under-18.yaml',
    old: '- launchApp:\n    clearState: true\n- openLink: ${HANDOVER_LINK}\n',
    new: `- launchApp:\n    clearState: true\n# the app has booted when the sign-in screen is drawn; a link opened during boot is lost (as STORY-091 does)\n${WAIT}- openLink: \${HANDOVER_LINK}\n`,
  },
];

const files = [...new Set(edits.map((e) => e.file))];
const texts = new Map(files.map((f) => [f, readFileSync(resolve(root, f), 'utf8')]));
const bad = edits.filter((e) => texts.get(e.file).split(e.old).length - 1 !== 1);
if (bad.length) {
  for (const e of bad) process.stderr.write(`${e.file}: the old text is not found exactly once.\n`);
  process.stderr.write('Nothing was changed.\n');
  process.exit(1);
}
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const e of edits) texts.set(e.file, texts.get(e.file).replace(e.old, () => e.new));
for (const [f, t] of texts) { writeFileSync(resolve(root, f), t); process.stdout.write(`amended ${f}\n`); }
