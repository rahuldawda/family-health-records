#!/usr/bin/env node
// Amendments (qa-lead, 21 Dec 2026), #92 (S5-B3), with the security review acb9b30: the protected flow e2e/mobile/STORY-051-locked-deeplink.yaml could not pass as written. It signs in with clearState and never turns the
// app lock on, and waitForAnimationToEnd does not wait the 5-minute lock time (about 400 s); waiting 5 real minutes in every CI run is too costly. Two changes:
//  1. The E2E build shortens the background lock time to 5 seconds (E2E_BACKGROUND_LOCK_MS, apps/mobile/src/lock-timeout.ts, only behind the literal EXPO_PUBLIC_E2E_STANDIN === '1' test; the contract is in
//     packages/core/test/STORY-078.lock-timer-override.test.ts and apps/mobile/test/STORY-051.lock-timeout-override.test.ts). The flow turns the app lock on from Settings with the emulator's device PIN (1234, set by the
//     harness with `adb shell locksettings set-pin 1234`), as STORY-078-lock-after-5-min.yaml does, sends the app to the background, waits 8 seconds (the 5 s override and a margin), and opens the card link.
//  2. The artefact guard names the constant: `E2E_BACKGROUND_LOCK_MS` joins MARKERS, so a release build that holds the override fails the dist scan. Idempotent.
//
//   node docs/testing/s5-protected-amendments/amend-b3-lock-timeout.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-lock-timeout.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const flow = 'e2e/mobile/STORY-051-locked-deeplink.yaml';
const flowEdits = [
  ['# The lock is turned on by the harness seed `seed-app-lock-on`; the app is locked by sending it to the background for the lock time (see STORY-078-lock-after-5-min.yaml).\n',
   '# Harness: the emulator has the device PIN 1234 (`adb shell locksettings set-pin 1234`). The flow turns the app lock on from Settings (as STORY-078-lock-after-5-min.yaml does), sends the app to the background and waits 8 seconds:\n'
   + '# the E2E build locks after 5 seconds (E2E_BACKGROUND_LOCK_MS, apps/mobile/src/lock-timeout.ts, docs/testing/s5/S5-B3.md), so the 5-minute rule stays proved by the unit test and no run waits 5 minutes.\n'],
  ['- pressKey: home\n- waitForAnimationToEnd:\n    timeout: 400000\n- openLink: ${ROUTE}\n',
   '- tapOn:\n    id: settings-open\n- tapOn:\n    id: lock-toggle\n- tapOn:\n    id: settings-back\n- assertVisible:\n    id: home-title\n'
   + '# away from the app for longer than the E2E lock time (5 s) with a margin\n- pressKey: home\n- extendedWaitUntil:\n    visible: "NEVER-VISIBLE-MARKER"\n    timeout: 8000\n    optional: true\n'
   + '- openLink: ${ROUTE}\n'],
];

const guard = 'scripts/ci/check-no-standin-in-artefacts.ts';
const END = '\n] as const;';
const LINE = "\n  'E2E_BACKGROUND_LOCK_MS', // the E2E-only 5-second background lock time of the locked deep link flow (S5-B3): never in a production build";

const flowText = readFileSync(resolve(root, flow), 'utf8');
const gText = readFileSync(resolve(root, guard), 'utf8');
const problems = flowEdits.filter(([old]) => flowText.split(old).length - 1 !== 1).map(([old]) => `${flow}: expected the old text exactly once: ${old.slice(0, 70)}`);
const start = gText.indexOf('export const MARKERS = [');
const end = start < 0 ? -1 : gText.indexOf(END, start);
if (start < 0 || end < 0 || gText.split(END).length - 1 !== 1) problems.push(`${guard}: the MARKERS list was not found exactly once`);
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
const already = gText.slice(start, end).includes("'E2E_BACKGROUND_LOCK_MS'");
if (check) { process.stdout.write(`ok: every old text is found exactly once${already ? '; the marker is already there' : ''}\n`); process.exit(0); }
writeFileSync(resolve(root, flow), flowEdits.reduce((t, [old, neu]) => t.replace(old, () => neu), flowText));
process.stdout.write(`amended ${flow}\n`);
if (already) process.stdout.write('already there: no marker change\n');
else { writeFileSync(resolve(root, guard), gText.slice(0, end) + LINE + gText.slice(end)); process.stdout.write(`amended ${guard}\n`); }
