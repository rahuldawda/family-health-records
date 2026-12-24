#!/usr/bin/env node
// Amendment to TWO PROTECTED drivers (qa, 24 Dec 2026; the checks get stricter, never weaker). Job 159165105866: logcat_marked found no start mark. The `maestro` shim of the driver scripts runs
// `logcat -c` before every flow (scripts/ci/s5a7-checks.sh), so both drivers looked at a log that had lost its beginning: STORY-108 failed, and STORY-009's "no hash in logcat" saw at most its last flow.
// Now the log is recorded as a stream from the start of the driver (logcat_stream_* in scripts/ci/logcat-proof.sh), FHR_KEEP_LOGCAT stops the shim clearing it, and no start mark, no end mark,
// a stream that died or a notice of lost lines is a failure.
// Changed assertion (STORY-009, for the qa-lead): a logcat that cannot be read was a NOTE and a pass; it is now a failure.
//   node docs/testing/s5-protected-amendments/amend-logcat-stream.mjs --check
//   node docs/testing/s5-protected-amendments/amend-logcat-stream.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const helper = (name) => `bash -c '. scripts/ci/logcat-proof.sh && ${name} "$@"' logcat`;

const S108 = [
  [
    "adb logcat -G 16M >/dev/null 2>&1 || true\n",
    "export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded\n" +
      "resized=$(adb logcat -G 16M 2>&1) && echo \"logcat -G 16M: accepted $resized\" || echo \"logcat -G 16M: refused $resized\"\n" +
      "adb logcat -g 2>&1 || true\n",
  ],
  ["sampler=''\n\n# who is who", "sampler=''\nstream=''\n\n# who is who"],
  ["# after each look: nothing of the report is in logcat,", "# after each look: nothing of the report is in the log recorded since the driver started,"],
  [
    "  adb logcat -d -v threadtime >\"$log\" || fail \"logcat could not be read\"\n",
    `  ${helper('logcat_stream_mark')} "$log" "$end" || fail "the recorded log has no end mark"\n` +
      `  ${helper('logcat_stream_check')} "$log" "$stream" || fail "the log was not recorded whole"\n` +
      '  cp "$log" "$log.seen" # the stream keeps writing while the copy is read\n',
  ],
  ['logcat_marked "$@"\' logcat "$log" "$1"', 'logcat_marked "$@"\' logcat "$log.seen" "$1"'],
  [
    "trap 'stop_sampling; rm -f \"$log\" \"$procs\"; $PSQL",
    `trap 'stop_sampling; ${helper('logcat_stream_stop').replace(/'/g, "'\\''")} "$stream"; rm -f "$log" "$log.err" "$log.seen" "$procs"; $PSQL`,
  ],
  [
    "\nDEVICE=$SURE\n",
    "trap 'exit 1' HUP INT TERM\n" +
      "\n# one recording for all three looks, so no line between two looks is lost\n" +
      "adb logcat -c || true\n" +
      `stream=$(${helper('logcat_stream_start')} "$log")\n` +
      'mark="s108-start-$$"\n' +
      `${helper('logcat_stream_mark')} "$log" "$mark" || fail "the recorded log has no start mark"\n` +
      "start_sampling\n" +
      "\nDEVICE=$SURE\n",
  ],
  [
    "  [ -z \"$mark\" ] || check_log \"$mark\" # what was written after the last look's check, before it is cleared away\n" +
      "  mark=\"s108-start-$look-$$\"\n" +
      "  : >\"$procs\" # the samples of this look only\n" +
      "  adb logcat -c || true\n" +
      "  adb shell log -t FhrCheck \"$mark\"\n" +
      "  start_sampling\n",
    "",
  ],
  ["-e LOOK=\"$look\"\n  stop_sampling\n", "-e LOOK=\"$look\"\n"],
  // the list of processes is not written while it is read: a line cut in half would give a process a second name
  ["  checks=$((checks + 1))\n", "  checks=$((checks + 1))\n  stop_sampling\n"],
  ["  [ \"$rc\" = 0 ] || fail \"the logcat check could not run\"\n", "  [ \"$rc\" = 0 ] || fail \"the logcat check could not run\"\n  start_sampling\n"],
];

const S009 = [
  [
    "adb logcat -c || true\n",
    "export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded\n" +
      "adb logcat -c || true\n" +
      "log=$(mktemp)\n" +
      `stream=$(${helper('logcat_stream_start')} "$log")\n` +
      `trap '${helper('logcat_stream_stop').replace(/'/g, "'\\''")} "$stream"; rm -f "$log" "$log.err"' EXIT\n` +
      "trap 'exit 1' HUP INT TERM\n" +
      `${helper('logcat_stream_mark')} "$log" "s009-start-$$" || fail "the recorded log has no start mark"\n`,
  ],
  [
    "lines=$(adb logcat -d | wc -l | tr -d ' ')\nif [ \"$lines\" -gt 0 ]; then\n",
    `${helper('logcat_stream_mark')} "$log" "s009-end-$$" || fail "the recorded log has no end mark"\n` +
      `${helper('logcat_stream_check')} "$log" "$stream" || fail "the log was not recorded whole"\n`,
  ],
  [
    "    adb logcat -d | grep -q \"$h\" && fail \"a hash of the fixture is in logcat\"\n  done\n  echo \"ok: no hash of the fixture in logcat\"\n" +
      "else\n  echo \"NOTE: logcat could not be read on this runner; the grep for the fixture's hashes did not run (say so in the PR)\"\nfi\n",
    "    grep -qF -- \"$h\" \"$log\" && fail \"a hash of the fixture is in logcat\"\n  done\n  echo \"ok: no hash of the fixture in logcat\"\n",
  ],
];

const done = [];
for (const [file, edits] of [['e2e/mobile/STORY-108-save-values.sh', S108], ['e2e/mobile/STORY-009-duplicate-file.sh', S009]]) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [from, to] of edits) {
    const n = text.split(from).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected ${JSON.stringify(from)} exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
    text = text.replace(from, () => to);
  }
  done.push([file, text]);
}
if (process.argv.includes('--check')) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
for (const [file, text] of done) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
