#!/usr/bin/env node
// Android e2e run 1 amendments to the PROTECTED slice 3 Maestro flows (android-qa, 20 Dec 2026), for the qa-lead and team lead to apply.
// Source: PR #13 run 50604254014: the five slice 2 flows pass, then STORY-100-about-you fails with "No visible element found: id: about-error" (the
// dump shows about-dob "12 3" and the reason "Add your date of birth"). Every other flow was re-read against the app on int/s3 (6a462fa): AppRoot,
// FamilyFlow, AboutYouScreen, AddPersonScreen, RecordAgreementScreen, ChildConsentScreen, ChildApprovalDialog, TransferOwnershipScreen,
// PeopleAndRolesScreen, ActivityScreen, kit.tsx and the catalogue (packages/i18n/locales/en/family.json), plus section 5a of the UI contract.
// Every edit repairs what a flow TARGETS (a wrong input, a navigation id, a screen the app does not show at that point, a lower-case word). No assertion is
// removed or loosened; two moved assertions keep their meaning (noted). Nothing here has been run: there is still no emulator in the QA container.
//
//   node docs/testing/s3-protected-amendments/amend-android-run-1.mjs --check          # every old text must occur exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend-android-run-1.mjs                  # apply (the team lead lifts the protection first and restores it afterwards)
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
  "file": "e2e/mobile/subflows/open-family.yaml",
  "note": "tab-more and more-family exist (contract 5a; MoreScreen, AppRoot)",
  "old": "# Slice 3 step: from Home to Family (FS-2): More tab, Family row (docs/design/NAVIGATION.md \"More\" tab). There are no test ids for the tab or the row in\n# docs/testing/SLICE3_UI_CONTRACT.md, so this taps their visible words; proposed ids: tab-more, more-family, more-activity (see the report).\n",
  "new": "# Slice 3 step: from Home to Family (FS-2): the More tab (`tab-more`), then the Family row (`more-family`); ids from docs/testing/SLICE3_UI_CONTRACT.md section 5a.\n"
 },
 {
  "file": "e2e/mobile/subflows/open-family.yaml",
  "note": "tap the ids",
  "old": "- tapOn: \"More\"\n- tapOn: \"Family\"\n",
  "new": "- tapOn:\n    id: tab-more\n- tapOn:\n    id: more-family\n"
 },
 {
  "file": "e2e/mobile/subflows/open-activity.yaml",
  "note": "comment",
  "old": "# Slice 3 step: from Home to Activity (SC-4): More tab, Activity row. Words, not ids, as in open-family.yaml.\n",
  "new": "# Slice 3 step: from Home to Activity (SC-4): the More tab (`tab-more`), then the Activity row (`more-activity`); ids from the UI contract section 5a.\n"
 },
 {
  "file": "e2e/mobile/subflows/open-activity.yaml",
  "note": "tap the ids",
  "old": "- tapOn: \"More\"\n- tapOn: \"Activity\"\n",
  "new": "- tapOn:\n    id: tab-more\n- tapOn:\n    id: more-activity\n"
 },
 {
  "file": "e2e/mobile/STORY-100-about-you.yaml",
  "note": "a missing year is \"date missing\" (AboutYouScreen: filled needs day, month and year; Continue stays disabled and there is no error line). \"Enter a year\" is for a year that is typed but is not four digits (core checkDateOfBirth), as web-qa did in web run 1",
  "old": "- inputText: \"12 3\"\n",
  "new": "- inputText: \"12 3 198\"\n"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "stale comment: the seeded owner is the stand-in owner now (ownerIdentitySql); there is no Seed Admin",
  "old": "# brother \"Bhanu Brother\" (caregiver), all past FS-1. The family also holds a seeded \"Seed Admin\" caregiver, so no head count is asserted.\n",
  "new": "# brother \"Bhanu Brother\" (caregiver), all past FS-1. The seeded owner is the stand-in's owner (e2e/support/seed-slice3.ts, ownerIdentitySql).\n"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "the three owner rows sit below the people list: scroll to each before asserting (320x640)",
  "old": "- assertVisible:\n    id: family-invite\n- assertVisible:\n    id: family-roles\n- assertVisible:\n    id: family-requests\n- scrollUntilVisible:\n    element:\n      id: family-add\n",
  "new": "- scrollUntilVisible:\n    element:\n      id: family-invite\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-invite\n- scrollUntilVisible:\n    element:\n      id: family-roles\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-roles\n- scrollUntilVisible:\n    element:\n      id: family-requests\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-requests\n- scrollUntilVisible:\n    element:\n      id: family-add\n"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "the line after a transfer has its own id (contract 5a: transfer-done)",
  "old": "- assertNotVisible: \".*is now the owner.*\"\n",
  "new": "- assertNotVisible:\n    id: transfer-done\n"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "transfer-done by id; after the transfer the app stays on the transfer screen (and launchApp keeps it there), so sign in again as the former owner: clean state, server data",
  "old": "- extendedWaitUntil:\n    visible: \".*Sita Sister is now the owner.*\"\n    timeout: 30000\n- assertNotVisible:\n    id: transfer-banner\n# the former owner, signed in again from the server's state: a caregiver\n- launchApp\n- assertVisible:\n    id: home-title\n- runFlow: subflows/open-family.yaml\n",
  "new": "- extendedWaitUntil:\n    visible:\n      id: transfer-done\n    timeout: 30000\n- assertVisible:\n    id: transfer-done\n    text: \".*Sita Sister is now the owner.*\"\n- assertNotVisible:\n    id: transfer-banner\n# the former owner, signed in again from the server's state: a caregiver\n- runFlow:\n    file: subflows/sign-in-as.yaml\n    env:\n      WHO: owner\n- runFlow: subflows/open-family.yaml\n"
 },
 {
  "file": "e2e/mobile/STORY-062-transfer-ownership.yaml",
  "note": "scroll to the new owner rows before asserting them",
  "old": "- runFlow: subflows/open-family.yaml\n- assertVisible:\n    id: family-invite\n- assertVisible:\n    id: family-roles\n- assertVisible:\n    id: family-requests\n- scroll\n",
  "new": "- runFlow: subflows/open-family.yaml\n- scrollUntilVisible:\n    element:\n      id: family-invite\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-invite\n- scrollUntilVisible:\n    element:\n      id: family-roles\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-roles\n- scrollUntilVisible:\n    element:\n      id: family-requests\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: family-requests\n- scroll\n"
 },
 {
  "file": "e2e/mobile/STORY-064-add-managed-profile.yaml",
  "note": "\"Read this to\" opens a separate reading screen with only Back (RecordAgreementScreen, showText): go back to the form before the ticks",
  "old": "- assertVisible:\n    id: agree-text\n    text: \".*Gita Grandma.*\"\n- scrollUntilVisible:\n    element:\n      id: agree-capacity\n",
  "new": "- assertVisible:\n    id: agree-text\n    text: \".*Gita Grandma.*\"\n- tapOn: \"Back\"\n- scrollUntilVisible:\n    element:\n      id: agree-capacity\n"
 },
 {
  "file": "e2e/mobile/STORY-092-parental-consent.yaml",
  "note": "Cancel with the parent box ticked goes straight back to Family (FamilyFlow/ChildConsentScreen onCancel); the \"ask the parent\" page is Cancel with nothing ticked",
  "old": "- scrollUntilVisible:\n    element:\n      id: child-tick-parent\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: child-tick-parent\n- scrollUntilVisible:\n    element:\n      id: child-agree\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: child-agree\n    enabled: false\n# Cancel: nothing is saved, and the person who is not the parent is told what to do\n",
  "new": "# Cancel with nothing ticked: nothing is saved, and the person who is not the parent is told what to do\n"
 },
 {
  "file": "e2e/mobile/STORY-092-parental-consent.yaml",
  "note": "the \"one box is not enough\" check moves to the real path, where the parent box is ticked first",
  "old": "- tapOn:\n    id: child-tick-parent\n- scrollUntilVisible:\n    element:\n      id: child-tick-agree\n",
  "new": "- tapOn:\n    id: child-tick-parent\n- scrollUntilVisible:\n    element:\n      id: child-agree\n    direction: DOWN\n    timeout: 20000\n- assertVisible:\n    id: child-agree\n    enabled: false\n- scrollUntilVisible:\n    element:\n      id: child-tick-agree\n"
 },
 {
  "file": "e2e/mobile/STORY-092-parental-consent.yaml",
  "note": "after \"Decline and delete\" the app shows only the declined line and no list; system Back returns to Family (reloaded), where the absence checks mean something",
  "old": "- extendedWaitUntil:\n    notVisible: \".*Tara Child.*\"\n    timeout: 20000\n# Kiran is approved: no child is waiting any more\n- assertNotVisible:\n    id: \"family-waiting-.*\"\n- assertNotVisible:\n    id: \"family-approve-.*\"\n",
  "new": "- extendedWaitUntil:\n    notVisible: \".*Tara Child.*\"\n    timeout: 20000\n- pressKey: back\n- extendedWaitUntil:\n    visible:\n      id: family-title\n    timeout: 30000\n- assertNotVisible: \".*Tara Child.*\"\n# Kiran is approved: no child is waiting any more (look at the top, scroll to the end, look again)\n- assertNotVisible:\n    id: \"family-waiting-.*\"\n- assertNotVisible:\n    id: \"family-approve-.*\"\n- scroll\n- scroll\n- assertNotVisible:\n    id: \"family-waiting-.*\"\n- assertNotVisible:\n    id: \"family-approve-.*\"\n"
 },
 {
  "file": "e2e/mobile/STORY-071-activity-log.yaml",
  "note": "comment: the catalogue says \"a caregiver\" (activity.role.caregiver)",
  "old": "\"Olive Owner made Sita Sister a Caregiver\" two days older",
  "new": "\"Olive Owner made Sita Sister a caregiver\" two days older"
 },
 {
  "file": "e2e/mobile/STORY-071-activity-log.yaml",
  "note": "activity.role.caregiver is \"{{actor}} made {{name}} a caregiver\" (lower case)",
  "old": "      text: \".*Olive Owner made Sita Sister a Caregiver.*\"\n",
  "new": "      text: \".*Olive Owner made Sita Sister a caregiver.*\"\n"
 },
 {
  "file": "e2e/mobile/STORY-071-activity-log.yaml",
  "note": "same, the assertion",
  "old": "- assertVisible: \".*Olive Owner made Sita Sister a Caregiver.*\"\n",
  "new": "- assertVisible: \".*Olive Owner made Sita Sister a caregiver.*\"\n"
 },
 {
  "file": "e2e/mobile/STORY-071-activity-log.yaml",
  "note": "the list loads after the screen opens (status loading first); the joins are newest, so scroll to the first invite entry",
  "old": "- assertVisible:\n    id: activity-title\n- assertVisible: \".*Olive Owner invited someone.*\"\n",
  "new": "- assertVisible:\n    id: activity-title\n- extendedWaitUntil:\n    visible:\n      id: \"activity-entry-.*\"\n    timeout: 30000\n- scrollUntilVisible:\n    element:\n      text: \".*Olive Owner invited someone.*\"\n    direction: DOWN\n    timeout: 20000\n- assertVisible: \".*Olive Owner invited someone.*\"\n"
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
