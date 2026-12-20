#!/usr/bin/env node
// Android e2e run 4 amendments to PROTECTED Maestro files (android-qa, 20 Dec 2026), for the qa-lead and team lead to apply.
// Source: PR #13 run 50612375402: STORY-062 fails with "No visible element found: id: family-invite"; the dump shows Family for "Olive Owner (you)" with
// family-leave and family-add and no waiting child. That is the FORMER owner's view (a caregiver, who cannot see Kiran, added by brother), so the failing step is
// the new owner's check at the end: sign-in-as sister signed in as the previous identity (owner). The seed is fine (the first steps passed as owner); the cause is the
// order in sign-in-as: the identity link was sent to an app that was still booting, so the app held it and acted on it after the sign-in screen was drawn
// (AppRoot handleUrl: pendingUrl until bootedRef). The tap then raced the identity change. Inferred from the dump and the code, not observed.
// Nothing here has been run: no emulator in the QA container.
//
//   node docs/testing/s3-protected-amendments/amend-android-run-4.mjs --check          # every old text must occur exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend-android-run-4.mjs                  # apply (the team lead lifts the protection first and restores it afterwards)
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
  "file": "e2e/mobile/subflows/sign-in-as.yaml",
  "note": "the identity link must reach a BOOTED app: a link that arrives during boot is held (AppRoot pendingUrl) and handled after the sign-in screen is already drawn, so the tap on Continue with Google can reach the stand-in before its identity changes and sign in as the PREVIOUS identity (run 50612375402: Olive, not Sita, after sign-in-as sister). Wait for the sign-in screen first, then switch, then tap",
  "old": "- launchApp:\n    clearState: true\n- openLink: \"fhr-e2e://identity?name=${WHO}\"\n- tapOn:\n    id: signin-google\n",
  "new": "- launchApp:\n    clearState: true\n# the app has booted when the sign-in screen is drawn; only then does the identity link act at once (a link during boot is held and acted on later)\n- extendedWaitUntil:\n    visible:\n      id: signin-google\n    timeout: 30000\n- openLink: \"fhr-e2e://identity?name=${WHO}\"\n- tapOn:\n    id: signin-google\n"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "say who is signed in: the former owner is \"Olive Owner (you)\" (a wrong identity now fails here with a clear reason, not three steps later)",
  "old": "- runFlow: subflows/open-family.yaml\n- assertVisible:\n    id: family-add\n# absence on a list that scrolls",
  "new": "- runFlow: subflows/open-family.yaml\n- assertVisible: \".*Olive Owner.*\\\\(you\\\\).*\"\n- assertVisible:\n    id: family-add\n# absence on a list that scrolls"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "same for the new owner: \"Sita Sister (you)\"",
  "old": "      WHO: sister\n- runFlow: subflows/open-family.yaml\n",
  "new": "      WHO: sister\n- runFlow: subflows/open-family.yaml\n- assertVisible: \".*Sita Sister.*\\\\(you\\\\).*\"\n"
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
