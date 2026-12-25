#!/usr/bin/env node
// STRICTER ASSERTIONS in three PROTECTED Android driver scripts (25 Dec 2026; docs/team/OPEN_FOLLOWUPS.md, "The log check after the STORY-009 flows"). For the qa-lead:
//  1. e2e/mobile/STORY-009-duplicate-file.sh: the hash check moves to the END, after the Calm flows, and looks for the hashes of both families (the standard ones are read
//     before the Calm seed wipes them). STRICTER: the same log stream, more of it, more hashes. An empty or malformed list now fails with ::error (logcat_hashes in scripts/ci/logcat-proof.sh).
//  2. e2e/mobile/STORY-001-upload.sh: records the log as one stream over all its flows (the #176/#177 helper) and runs `logs` after the LAST flow (the viewer), not before it.
//  3. e2e/mobile/STORY-001-upload-device-checks.sh, step `logs`: reads that stream (env LOG), not `adb logcat -d` since the last clear, and fails when there is none. STRICTER.
//     ADDED assertion: no line of the app holds the name of a file the driver pushed (fhr-fixture-report, -scan, -removal, fhr-photo). The word CANARY-name, which the old check
//     looks for in all of logcat, is still looked for there, though no file of this driver carries it.
// Nothing is removed or relaxed.
//
//   node docs/testing/s5-protected-amendments/amend-log-check-gaps.mjs --check
//   node docs/testing/s5-protected-amendments/amend-log-check-gaps.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = resolve(import.meta.dirname, '../../..');
const proof = (fn) => `bash -c '. scripts/ci/logcat-proof.sh && ${fn} "$@"' logcat`;

export const EDITS = {
  'e2e/mobile/STORY-009-duplicate-file.sh': [
    [
      `stream=$(${proof('logcat_stream_start')} "$log")\n`,
      `std_hashes=$(mktemp); calm_hashes=$(mktemp)\nstream=$(${proof('logcat_stream_start')} "$log")\n`,
    ],
    [`"$stream"; rm -f "$log" "$log.err"' EXIT\n`, `"$stream"; rm -f "$log" "$log.err" "$std_hashes" "$calm_hashes"' EXIT\n`],
    [
      `# ---- logcat: no hash of the fixture (the stored copy's and the original's) anywhere in it
${proof('logcat_stream_mark')} "$log" "s009-end-$$" || fail "the recorded log has no end mark"
${proof('logcat_stream_check')} "$log" "$stream" || fail "the log was not recorded whole"
  for h in $($PSQL -At -c "select sha256 from public.documents where profile_id = '$PARENT' union select source_sha256 from public.documents where profile_id = '$PARENT'"); do
    grep -qF -- "$h" "$log" && fail "a hash of the fixture is in logcat"
  done
  echo "ok: no hash of the fixture in logcat"
`,
      `# the hashes of the standard family's documents (the stored copy's and the original's), read before the Calm seed wipes them; the log is checked at the end
hashes() { $PSQL -At -c "select sha256 from public.documents where profile_id = '$PARENT' union select source_sha256 from public.documents where profile_id = '$PARENT'" > "$1" || fail "the fixture's hashes could not be read"; }
hashes "$std_hashes"
`,
    ],
    [
      `-e SKIPPED="$SKIPPED"\necho "ok: STORY-009 duplicate flows"\n`,
      `-e SKIPPED="$SKIPPED"

# ---- logcat: no hash of the fixture anywhere in the log of ALL the flows above, standard and Calm
hashes "$calm_hashes"
${proof('logcat_stream_mark')} "$log" "s009-end-$$" || fail "the recorded log has no end mark"
${proof('logcat_stream_check')} "$log" "$stream" || fail "the log was not recorded whole"
${proof('logcat_hashes')} "$log" "$std_hashes" "$calm_hashes" || fail "the hash check of logcat did not pass"
echo "ok: no hash of the fixture in logcat"
echo "ok: STORY-009 duplicate flows"
`,
    ],
  ],
  'e2e/mobile/STORY-001-upload.sh': [
    [
      `sh e2e/mobile/STORY-001-upload-device-checks.sh perms\n`,
      `sh e2e/mobile/STORY-001-upload-device-checks.sh perms
# the log of every flow below, recorded as one stream: a dump at the end holds only what came after the last clear
export FHR_KEEP_LOGCAT=1 # the maestro shim must not clear the log that is being recorded
adb logcat -c || true
log=$(mktemp)
stream=$(${proof('logcat_stream_start')} "$log")
trap 'bash -c '\\''. scripts/ci/logcat-proof.sh && logcat_stream_stop "$@"'\\'' logcat "$stream"; rm -f "$log" "$log.err"' EXIT
trap 'exit 1' HUP INT TERM
${proof('logcat_stream_mark')} "$log" "s001-start-$$" || { echo "FAIL: the recorded log has no start mark" >&2; exit 1; }
`,
    ],
    [
      `sh e2e/mobile/STORY-001-upload-device-checks.sh logs
maestro test e2e/mobile/STORY-001-upload-viewer.yaml -e WHO="$VIEWER"
`,
      `maestro test e2e/mobile/STORY-001-upload-viewer.yaml -e WHO="$VIEWER"
${proof('logcat_stream_mark')} "$log" "s001-end-$$" || { echo "FAIL: the recorded log has no end mark" >&2; exit 1; }
${proof('logcat_stream_check')} "$log" "$stream" || { echo "FAIL: the log was not recorded whole" >&2; exit 1; }
LOG="$log" sh e2e/mobile/STORY-001-upload-device-checks.sh logs
`,
    ],
  ],
  'e2e/mobile/STORY-001-upload-device-checks.sh': [
    [`and OWNER_PROFILE (the person the flow added for); for \`logs\`: CANARY`, `and OWNER_PROFILE (the person the flow added for); for \`logs\`: LOG (the log recorded as a stream over the flows), CANARY`],
    [
      `    adb logcat -d | grep -q "\${CANARY:-CANARY-name}" && fail "the fixture's name is in logcat"
    echo "ok: no file name in logcat" ;;
`,
      `    [ -s "\${LOG:-}" ] || { echo "::error title=The file name check could not run::no recorded log, so nothing was checked"; fail "no recorded log"; }
    grep -q -- "\${CANARY:-CANARY-name}" "$LOG" && fail "the fixture's name is in logcat"
    live=$(adb shell pidof "$PKG" 2>/dev/null | tr -d '\\r')
    ${proof('logcat_app_holds')} "$LOG" "$live" fhr-fixture-report fhr-fixture-scan fhr-fixture-removal fhr-photo || fail "the app's log holds a file name of the fixtures, or could not be checked"
    echo "ok: no file name in logcat" ;;
`,
    ],
  ],
};

/** The new text of each file; throws on the first old text not found exactly once. */
export function amended(root = ROOT) {
  return Object.fromEntries(Object.entries(EDITS).map(([file, edits]) => {
    let text = readFileSync(resolve(root, file), 'utf8');
    for (const [from, to] of edits) {
      const n = text.split(from).length - 1;
      if (n !== 1) throw new Error(`${file}: expected the old text exactly once, found ${n}: ${from.slice(0, 60)}`);
      text = text.replace(from, () => to);
    }
    return [file, text];
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let files;
  try { files = amended(); } catch (e) { process.stderr.write(`${e.message}\nNothing was changed.\n`); process.exit(1); }
  if (process.argv.includes('--check')) { process.stdout.write(`ok: ${Object.values(EDITS).flat().length} old texts, each found exactly once\n`); process.exit(0); }
  for (const [file, text] of Object.entries(files)) { writeFileSync(resolve(ROOT, file), text); process.stdout.write(`amended ${file}\n`); }
}
