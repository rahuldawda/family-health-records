#!/usr/bin/env node
// Amendment (qa-lead, 23 Dec 2026) of the six PROTECTED Maestro flows that no CI job ran, now wired into the Android parts (scripts/ci/android-parts.sh), and of the PROTECTED
// scripts/ci/android-parts.test.mjs, whose NOT_RUN list becomes empty. The flows were never run; reading them against the Android screens found the following.
//   1. STORY-073: wrong since S5-B3 and S5-B7. Calm Home HAS the "Emergency card" entry (AC5) and the empty Trends tab says "No reports yet" (amend-b7-calm-shell-trends-empty did the same on web).
//      The entry is now asserted on Home and asserted absent on Reports.
//   2. STORY-090 onboarding: wrong. Back from About returns to Settings (not Home), and in Standard look "Sign out" is on Home, not in Settings. The flow now goes back to Home and signs out there.
//   3. All six: scroll steps for 320x640 (and 200% text for STORY-073, which runs a second time at font scale 2.0). No assertion is removed or weakened; a scroll returns at once when the element is on screen.
//
//   node docs/testing/s5-protected-amendments/amend-unrun-android-flows.mjs --check
//   node docs/testing/s5-protected-amendments/amend-unrun-android-flows.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');

const scroll = (key, value, direction = 'DOWN') => `- scrollUntilVisible:\n    element:\n      ${key}: ${value}\n    direction: ${direction}\n    timeout: 20000\n`;
const id = (v, d) => scroll('id', v, d);
const text = (v, d) => scroll('text', JSON.stringify(v), d);
const tap = (v) => `- tapOn:\n    id: ${v}\n`;
const visible = (v) => `- assertVisible:\n    id: ${v}\n`;

const UNTIL = '.*You can undo this until [0-9]{1,2} [A-Za-z]{3} 20[0-9]{2}, [0-9]{1,2}:[0-9]{2} (am|pm)\\\\..*'; // as written inside the YAML double quotes
const textRaw = (yamlEscaped) => `- scrollUntilVisible:\n    element:\n      text: "${yamlEscaped}"\n    direction: DOWN\n    timeout: 20000\n`;

/** file -> [old, new] pairs, applied in order; each `old` must be found exactly once at the moment it is applied */
const edits = {
  'e2e/mobile/STORY-068-leave-group.yaml': [
    ['- assertVisible:\n    id: leave-goes\n', id('leave-goes') + '- assertVisible:\n    id: leave-goes\n'],
    ['- assertVisible:\n    id: leave-stays\n', id('leave-stays') + '- assertVisible:\n    id: leave-stays\n'],
    [tap('leave-cancel') + visible('family-leave') + tap('family-leave'), tap('leave-cancel') + id('family-leave') + visible('family-leave') + tap('family-leave')],
  ],
  'e2e/mobile/STORY-072-calm-mode-setup.yaml': [
    ['- assertVisible: "Calm (simple, large)"\n- assertVisible: "Standard"\n', text('Calm (simple, large)') + '- assertVisible: "Calm (simple, large)"\n' + text('Standard') + '- assertVisible: "Standard"\n'],
    ['# AC1 AC2: choose Calm, the word "Selected" appears, Continue works, Home follows in the Calm layout\n- tapOn:\n    id: look-choice-calm\n- assertVisible:\n',
      '# AC1 AC2: choose Calm, the word "Selected" appears, Continue works, Home follows in the Calm layout\n' + id('look-choice-calm', 'UP') + tap('look-choice-calm') + id('look-selected-calm') + '- assertVisible:\n'],
    [tap('settings-look'), id('settings-look') + tap('settings-look')],
    [tap('look-choice-standard'), id('look-choice-standard') + tap('look-choice-standard')],
  ],
  'e2e/mobile/STORY-073-calm-shell.yaml': [
    [tap('signin-google'), id('signin-google') + tap('signin-google')],
    ['- assertVisible: "No results yet"\n- assertVisible:\n    id: settings-open\n', text('No results yet') + '- assertVisible: "No results yet"\n- assertVisible:\n    id: settings-open\n'],
    ['- assertNotVisible: "Emergency card"\n', '# AC5: Calm Home has the "Emergency card" entry\n' + id('home-emergency', 'UP') + '- assertVisible:\n    id: home-emergency\n    text: "Emergency card"\n'],
    [tap('calm-tab-reports') + '- assertVisible: "No reports yet"\n', id('calm-tab-reports', 'UP') + tap('calm-tab-reports') + text('No reports yet') + '- assertVisible: "No reports yet"\n- assertNotVisible:\n    id: home-emergency\n'],
    [tap('calm-tab-trends') + '- assertVisible: "No results yet"\n', id('calm-tab-trends', 'UP') + tap('calm-tab-trends') + id('trends-empty') + '- assertVisible:\n    id: trends-empty\n    text: "No reports yet"\n'],
    [tap('calm-tab-home') + '- assertVisible: "No results yet"\n', id('calm-tab-home', 'UP') + tap('calm-tab-home') + text('No results yet') + '- assertVisible: "No results yet"\n'],
  ],
  'e2e/mobile/STORY-090-disclaimer-onboarding.yaml': [
    ['- assertVisible:\n    id: disclaimer-bold\n- assertVisible:\n    id: disclaimer-understand\n', id('disclaimer-bold') + '- assertVisible:\n    id: disclaimer-bold\n' + id('disclaimer-understand') + '- assertVisible:\n    id: disclaimer-understand\n'],
    ['- assertVisible:\n    id: disclaimer-emergency\n- assertVisible:\n    id: disclaimer-signout\n', id('disclaimer-emergency') + '- assertVisible:\n    id: disclaimer-emergency\n' + id('disclaimer-signout') + '- assertVisible:\n    id: disclaimer-signout\n'],
    ['# the emergency card opens from the step, and Back returns to the step\n- tapOn:\n    id: disclaimer-emergency\n', '# the emergency card opens from the step, and Back returns to the step\n' + id('disclaimer-emergency', 'UP') + tap('disclaimer-emergency')],
    ['- back\n- extendedWaitUntil:\n    visible:\n      id: disclaimer-understand\n    timeout: 15000\n', '- back\n- extendedWaitUntil:\n    visible:\n      id: disclaimer-title\n    timeout: 15000\n' + id('disclaimer-understand') + visible('disclaimer-understand')],
    ['# "I understand": Home, and never the step again\n- tapOn:\n    id: disclaimer-understand\n', '# "I understand": Home, and never the step again\n' + id('disclaimer-understand') + tap('disclaimer-understand')],
    [tap('settings-about'), id('settings-about') + tap('settings-about')],
    ['- assertVisible:\n    id: aboutapp-agreed\n', id('aboutapp-agreed') + '- assertVisible:\n    id: aboutapp-agreed\n'],
    ['- assertVisible:\n    id: aboutapp-version\n', id('aboutapp-version') + '- assertVisible:\n    id: aboutapp-version\n'],
    ['- assertVisible:\n    id: aboutapp-licences\n', id('aboutapp-licences') + '- assertVisible:\n    id: aboutapp-licences\n'],
    ['# sign out at the end (the offline case is in STORY-090-disclaimer-offline.yaml)\n- scrollUntilVisible:\n    element:\n      id: settings-open\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: settings-open\n- scrollUntilVisible:\n    element:\n      id: signout-button\n',
      '# Back from About is Settings; in the Standard look "Sign out" is on Home. Sign out at the end (the offline case is in STORY-090-disclaimer-offline.yaml)\n' + tap('settings-back') + id('signout-button')],
  ],
  'e2e/mobile/STORY-090-disclaimer-offline.yaml': [
    ['- setAirplaneMode: enabled\n', id('disclaimer-understand') + '- setAirplaneMode: enabled\n'],
  ],
  'e2e/mobile/STORY-101-withdraw-consent.yaml': [
    ['- tapOn: "Nani Withdraw"\n', text('Nani Withdraw') + '- tapOn: "Nani Withdraw"\n'],
    ['- assertVisible: "Nani Withdraw\'s page will be hidden from the family right now."\n', text("Nani Withdraw's page will be hidden from the family right now.") + '- assertVisible: "Nani Withdraw\'s page will be hidden from the family right now."\n'],
    [`- assertVisible: "${UNTIL}"\n- assertVisible: ".*Every backup copy will be gone by.*"\n`,
      textRaw(UNTIL) + `- assertVisible: "${UNTIL}"\n` + text('.*Every backup copy will be gone by.*') + '- assertVisible: ".*Every backup copy will be gone by.*"\n'],
    [tap('withdraw-cancel') + visible('person-withdraw') + tap('person-withdraw'), tap('withdraw-cancel') + id('person-withdraw') + visible('person-withdraw') + tap('person-withdraw')],
    ['- assertVisible:\n    id: person-withdrawn-banner\n- assertVisible:\n    id: person-undo\n', id('person-withdrawn-banner') + '- assertVisible:\n    id: person-withdrawn-banner\n' + id('person-undo') + '- assertVisible:\n    id: person-undo\n'],
    ['- assertVisible: "Nothing was changed. The withdrawal stands."\n- tapOn: "OK"\n- assertVisible:\n    id: person-undo\n', '- assertVisible: "Nothing was changed. The withdrawal stands."\n- tapOn: "OK"\n' + id('person-undo') + '- assertVisible:\n    id: person-undo\n'],
  ],
  'scripts/ci/android-parts.test.mjs': [
    ["// In e2e/mobile but run by no CI job, before the split as after it. An entry that starts to run, or whose file goes, fails the test: keep the list true.\nconst NOT_RUN = ['STORY-068-leave-group', 'STORY-072-calm-mode-setup', 'STORY-073-calm-shell', 'STORY-090-disclaimer-offline', 'STORY-090-disclaimer-onboarding', 'STORY-101-withdraw-consent'];\n",
      '// In e2e/mobile but run by no CI job. Empty: every flow runs. An entry needs a reason on its line; one that starts to run, or whose file goes, fails the test.\nconst NOT_RUN = [];\n'],
  ],
};

const results = [];
for (const [file, pairs] of Object.entries(edits)) {
  let body = readFileSync(resolve(root, file), 'utf8');
  for (const [old, neu] of pairs) {
    const n = body.split(old).length - 1;
    if (n !== 1) {
      process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${JSON.stringify(old.slice(0, 90))}\nNothing was changed.\n`);
      process.exit(1);
    }
    body = body.replace(old, () => neu);
  }
  results.push([file, body]);
}
if (check) {
  process.stdout.write('ok: every old text found exactly once\n');
  process.exit(0);
}
for (const [file, body] of results) {
  writeFileSync(resolve(root, file), body);
  process.stdout.write(`amended ${file}\n`);
}
