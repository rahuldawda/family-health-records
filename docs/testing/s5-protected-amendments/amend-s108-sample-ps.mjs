#!/usr/bin/env node
// Amendment to ONE PROTECTED driver (qa, 24 Dec 2026, proof data only, the check gets no weaker): e2e/mobile/STORY-108-save-values.sh listed the processes once, after `maestro test`, when
// Maestro had already removed its driver. Job 159136939078: 960 lines by a pid with no name, and no way to tell who it was. `ps` is now sampled every 2 s while the flow runs (appended to the
// same file, started after the log is cleared, stopped on pass, failure and exit). logcat_marked (scripts/ci/logcat-proof.sh) still decides by pid and exact process name.
//   node docs/testing/s5-protected-amendments/amend-s108-sample-ps.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s108-sample-ps.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'e2e/mobile/STORY-108-save-values.sh';
const EDITS = [
  [
    "mark=''\n",
    "mark=''\n" +
      "sampler=''\n" +
      '\n' +
      "# who is who while the flow runs: Maestro removes its driver when it closes, so a list taken afterwards cannot name the pid that wrote the log\n" +
      'start_sampling() {\n' +
      '  : >"$log.sampling"\n' +
      '  (while [ -e "$log.sampling" ] && kill -0 $$ 2>/dev/null; do\n' +
      "    adb shell ps -A -o PID,UID,NAME </dev/null 2>/dev/null | tr -d '\\r' >>\"$procs\" || true\n" +
      '    sleep 2\n' +
      '  done) &\n' +
      '  sampler=$!\n' +
      '}\n' +
      'stop_sampling() {\n' +
      '  rm -f "$log.sampling"\n' +
      '  [ -z "$sampler" ] || wait "$sampler" 2>/dev/null || true\n' +
      "  sampler=''\n" +
      '}\n',
  ],
  [
    "  adb shell ps -A -o PID,UID,NAME 2>/dev/null | tr -d '\\r' >\"$procs\" || true\n",
    "  adb shell ps -A -o PID,UID,NAME 2>/dev/null | tr -d '\\r' >>\"$procs\" || true\n",
  ],
  [
    "trap 'rm -f \"$log\" \"$procs\"; $PSQL",
    "trap 'stop_sampling; rm -f \"$log\" \"$procs\"; $PSQL",
  ],
  [
    '  adb logcat -c || true\n  adb shell log -t FhrCheck "$mark"\n',
    '  : >"$procs" # the samples of this look only\n  adb logcat -c || true\n  adb shell log -t FhrCheck "$mark"\n  start_sampling\n',
  ],
  [
    '-e LOOK="$look"\n  check_rows',
    '-e LOOK="$look"\n  stop_sampling\n  check_rows',
  ],
];

let text = readFileSync(resolve(root, F), 'utf8');
for (const [from, to] of EDITS) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${F}: expected ${JSON.stringify(from)} exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text);
process.stdout.write(`amended ${F}\n`);
