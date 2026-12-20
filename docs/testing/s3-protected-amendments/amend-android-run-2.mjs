#!/usr/bin/env node
// Android e2e run 2 amendments to PROTECTED Maestro flows (android-qa, 20 Dec 2026), for the qa-lead and team lead to apply.
// 1. STORY-091-consent (slice 2) failed on run 50606328952 after 22 s with "id: invite-preview is visible"; the dump shows the plain sign-in screen with the
//    app in the foreground. The flow's first step after openLink was a bare assertVisible (and the next two went straight to a tap); STORY-067, which
//    passed, uses scrollUntilVisible with a 20 s timeout. After launchApp with clearState the app is still booting (AppRoot reads the lock preference
//    and the session, each raced against 5 s, and handles the link only after that), so a slow emulator makes the first assertion run too early. The
//    edits wait for the sign-in screen, then give the preview 30 s. No assertion is removed or loosened. This is a hypothesis from the dump and the
//    code, not a proven cause: the log has no "link: received" line to show when the app got the link (see the diagnostics proposed in the report).
// 2. STORY-092-parental-consent after ed5aabf: the flow still holds (one system Back dismisses the declined line, Family stays); one assertion is added.
// Nothing here has been run: there is still no emulator in the QA container.
//
//   node docs/testing/s3-protected-amendments/amend-android-run-2.mjs --check          # every old text must occur exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend-android-run-2.mjs                  # apply (the team lead lifts the protection first and restores it afterwards)
//   node ... --root <dir>                                                              # apply to another checkout (a scratch copy), for trying it
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

// Each edit: the file, why, the exact old text (must occur once) and the new text. Edits to one file apply in order.
const edits = [
 {
  "file": "e2e/mobile/STORY-091-consent.yaml",
  "note": "run 50606328952: the first assertVisible after openLink does not wait for a cold app. launchApp clearState returns before the JS boot has finished (the boot reads the lock preference and the session, each with a 5 s limit) and the app only then handles the link; the dump shows SI-1. Wait for the sign-in screen (the app has booted), then give the preview 30 s, as STORY-067 does with scrollUntilVisible (20 s)",
  "old": "- launchApp:\n    clearState: true\n- openLink: ${INVITE_LINK}\n- assertVisible:\n    id: invite-preview\n",
  "new": "- launchApp:\n    clearState: true\n- extendedWaitUntil:\n    visible:\n      id: signin-google\n    timeout: 30000\n- openLink: ${INVITE_LINK}\n- extendedWaitUntil:\n    visible:\n      id: invite-preview\n    timeout: 30000\n- assertVisible:\n    id: invite-preview\n"
 },
 {
  "file": "e2e/mobile/STORY-091-consent.yaml",
  "note": "same wait before the first tap on the second open of the link",
  "old": "# second try: CN-1 -> CN-2\n- openLink: ${INVITE_LINK}\n- tapOn:\n    id: invite-join\n",
  "new": "# second try: CN-1 -> CN-2\n- openLink: ${INVITE_LINK}\n- extendedWaitUntil:\n    visible:\n      id: invite-preview\n    timeout: 30000\n- tapOn:\n    id: invite-join\n"
 },
 {
  "file": "e2e/mobile/STORY-091-consent.yaml",
  "note": "same wait before the first tap on the third open of the link",
  "old": "# the harness set (sister).\n- openLink: ${INVITE_LINK}\n- tapOn:\n    id: invite-join\n",
  "new": "# the harness set (sister).\n- openLink: ${INVITE_LINK}\n- extendedWaitUntil:\n    visible:\n      id: invite-preview\n    timeout: 30000\n- tapOn:\n    id: invite-join\n"
 },
 {
  "file": "e2e/mobile/STORY-092-parental-consent.yaml",
  "note": "ed5aabf: the declined line is shown over the Family list and system Back first closes it (approvalReducer cancel); the flow already presses Back once and waits for Family. Added: the declined line is gone after that Back, so a message that outlives the decline is caught",
  "old": "- pressKey: back\n- extendedWaitUntil:\n    visible:\n      id: family-title\n    timeout: 30000\n- assertNotVisible: \".*Tara Child.*\"\n",
  "new": "- pressKey: back\n- extendedWaitUntil:\n    visible:\n      id: family-title\n    timeout: 30000\n- assertNotVisible:\n    id: approval-snackbar\n- assertNotVisible: \".*Tara Child.*\"\n"
 }
];

let failed = false;
const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
const results = [];
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${file}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))}\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  results.push([file, text, list.length]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text, n] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file} (${n} change${n > 1 ? 's' : ''})\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'All old texts found exactly once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
