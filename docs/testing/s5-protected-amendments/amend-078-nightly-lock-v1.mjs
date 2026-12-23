#!/usr/bin/env node
// Amendment to a PROTECTED Android flow (STORY-078 AC1, the nightly lock flow), written and approved by the qa-lead, 23 Dec 2026.
// Why the test is wrong: the Android E2E build locks after 5 s (E2E_BACKGROUND_LOCK_MS, S5-B3), but the flow asserts "not locked" after 4 minutes away, so it cannot pass.
// What is lost: the real-clock "still open after 4 minutes" and the real 5-minute wait. The 5-minute rule and the 4:59/5:00 boundary stay proved with a fake clock in the
// core lock-timer unit test. A short "not locked yet" step is left out on purpose: under 5 s on an emulator it would be flaky.
//
//   node docs/testing/s5-protected-amendments/amend-078-nightly-lock-v1.mjs --check
//   node docs/testing/s5-protected-amendments/amend-078-nightly-lock-v1.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-078-lock-after-5-min.yaml';

const edits = [
  [`# STORY-078 AC1 on a real device clock: after 5 minutes in the background the app shows the lock screen before any record is drawn.
# Takes just over 5 minutes, so it is tagged nightly and not pr-smoke. The boundary at 4:59/5:00 is proved by the unit test with a
# fake clock. The app measures with a monotonic clock, so the harness cannot shorten this by changing the emulator's date.
# Harness: as STORY-078-app-lock.yaml (member signed in, app lock on, PIN 1234).
`, `# STORY-078 AC1 on a real device: after the app has been in the background longer than the lock time, it shows the lock screen and draws no record.
# The E2E build locks after 5 s (E2E_BACKGROUND_LOCK_MS, apps/mobile/src/lock-timeout.ts), so this flow waits 8 s. The 5-minute rule and the 4:59/5:00 boundary are proved
# by the core lock-timer unit test with a fake clock. The file keeps its old name: the harness and the plan refer to it.
# Harness: as STORY-078-app-lock.yaml (member signed in, PIN 1234).
`],
  ['name: STORY-078 lock after 5 minutes in the background\n', 'name: STORY-078 lock after the time in the background\n'],
  [`- tapOn:
    id: lock-toggle
`, `- scrollUntilVisible:
    element:
      id: lock-toggle
    direction: DOWN
    timeout: 20000
- tapOn:
    id: lock-toggle
`],
  [`# 4 minutes away from the app (home screen), come back: not locked
- pressKey: home
- extendedWaitUntil:
    visible: "NEVER-VISIBLE-MARKER"
    timeout: 240000
    optional: true
- launchApp:
    stopApp: false
- assertVisible:
    id: home-title
- assertNotVisible:
    id: lock-screen
# 5 minutes 5 seconds away: locked, and no record is drawn
- pressKey: home
- extendedWaitUntil:
    visible: "NEVER-VISIBLE-MARKER"
    timeout: 305000
    optional: true
- launchApp:
    stopApp: false
- assertVisible:
    id: lock-screen
`, `# away for longer than the lock time, with a margin: locked, and no record is drawn
- pressKey: home
- extendedWaitUntil:
    visible: "NEVER-VISIBLE-MARKER"
    timeout: 8000
    optional: true
- launchApp:
    stopApp: false
- extendedWaitUntil:
    visible:
      id: lock-screen
    timeout: 20000
`],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}: ${JSON.stringify(from.slice(0, 60))}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (check) { process.stdout.write('ok: all old texts found once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
