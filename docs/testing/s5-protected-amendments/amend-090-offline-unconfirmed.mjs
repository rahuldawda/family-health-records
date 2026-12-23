#!/usr/bin/env node
// Amendment to ONE PROTECTED Maestro flow (STORY-090), qa-lead, 23 Dec 2026. A CHANGED ASSERTION.
// The flow expected that an "I understand" tapped offline is remembered across an offline restart. The approved rule is the opposite (docs/design/contracts/S5-B5.md Decision 8,
// compliance; docs/testing/s5/S5-B5.md DS-7): until the server has confirmed, the step shows again, and it never skips. Android run 51270658725 showed the app doing that.
// The flow now asserts: (1) offline, never confirmed: the step shows again after a restart; (2) online: the queued tap is sent with no second tap and Home appears;
// (3) confirmed earlier: an offline restart goes to Home. The server record is still checked by run-maestro.sh (check-ack).
//
//   node docs/testing/s5-protected-amendments/amend-090-offline-unconfirmed.mjs --check
//   node docs/testing/s5-protected-amendments/amend-090-offline-unconfirmed.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'e2e/mobile/STORY-090-disclaimer-offline.yaml';

// [old, new]: each old text must occur exactly once
const edits = [
  [
    '# STORY-090 AC2 on Android, offline (S5-B5, qa-lead): with no network the step shows from the bundled text, "I understand" works and Home appears, and a restart offline does not show the step again once the person\n'
    + '# has tapped (the queued acknowledgement is kept on the phone, in secure storage, until it is sent). UNRUN (no emulator in the QA container, 21 Dec 2026). CI only. Contract: docs/design/contracts/S5-B5.md Decision 8.\n',
    '# STORY-090 AC2 on Android, offline (S5-B5, qa-lead): with no network the step shows from the bundled text and "I understand" works. Until the server has confirmed, a restart shows the step again (it never skips);\n'
    + '# the queued tap is sent once the network is back; after that an offline restart goes to Home. CI only. Contract: docs/design/contracts/S5-B5.md Decision 8.\n',
  ],
  [
    '# a restart offline: the step does not come back (the acknowledgement is queued on the phone)\n'
    + '- stopApp\n'
    + '- launchApp\n'
    + '- extendedWaitUntil:\n'
    + '    visible:\n'
    + '      id: home-title\n'
    + '    timeout: 60000\n'
    + '- assertNotVisible:\n'
    + '    id: disclaimer-title\n'
    + '- setAirplaneMode: disabled\n'
    + '# the queue is sent when the network is back; the person stays on Home\n'
    + '- extendedWaitUntil:\n'
    + '    visible:\n'
    + '      id: home-title\n'
    + '    timeout: 60000\n'
    + '- assertNotVisible:\n'
    + '    id: disclaimer-title\n',
    '# a restart offline, never confirmed by the server: the step shows again\n'
    + '- stopApp\n'
    + '- launchApp\n'
    + '- extendedWaitUntil:\n'
    + '    visible:\n'
    + '      id: disclaimer-title\n'
    + '    timeout: 60000\n'
    + '- assertNotVisible:\n'
    + '    id: home-title\n'
    + '- setAirplaneMode: disabled\n'
    + '# the queued tap is sent at a start with a network, with no second tap. The emulator\'s network takes a moment to return and a start checks once, so the start is what repeats.\n'
    + '- retry:\n'
    + '    maxRetries: 3\n'
    + '    commands:\n'
    + '      - stopApp\n'
    + '      - launchApp\n'
    + '      - extendedWaitUntil:\n'
    + '          visible:\n'
    + '            id: home-title\n'
    + '          timeout: 30000\n'
    + '- assertNotVisible:\n'
    + '    id: disclaimer-title\n'
    + '# confirmed earlier: an offline start does not show the step again\n'
    + '- setAirplaneMode: enabled\n'
    + '- stopApp\n'
    + '- launchApp\n'
    + '- extendedWaitUntil:\n'
    + '    visible:\n'
    + '      id: home-title\n'
    + '    timeout: 60000\n'
    + '- assertNotVisible:\n'
    + '    id: disclaimer-title\n'
    + '- setAirplaneMode: disabled\n',
  ],
];

let text = readFileSync(resolve(root, file), 'utf8');
const problems = [];
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) problems.push(`${file}: expected 1 of ${JSON.stringify(from.slice(0, 80))}, found ${n}`);
  else text = text.replace(from, () => to);
}
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
