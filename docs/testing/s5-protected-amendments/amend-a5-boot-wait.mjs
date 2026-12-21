#!/usr/bin/env node
// Amendment to ONE PROTECTED S5-A5 flow (team lead, fast path: a wait only, 21 Dec 2026). The self-test link was sent before the app's JS had started, so the link was lost
// (CI logcat: the link reached MainActivity 0.2 s after the process started and about 0.9 s before "Running main"). Same fix as e2e/mobile/subflows/sign-in-as.yaml: wait for the
// sign-in screen (the app has booted) before opening the link. No assertion or expected value changes.
//
//   node docs/testing/s5-protected-amendments/amend-a5-boot-wait.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a5-boot-wait.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'e2e/mobile/STORY-006-android-engines.yaml', edits: [
    ['    clearState: true\n- openLink: fhr-e2e://engines-selftest\n',
     '    clearState: true\n# the app has booted when the sign-in screen is drawn; a link sent earlier reaches the activity before the JS listener exists and is lost\n- extendedWaitUntil:\n    visible:\n      id: signin-google\n    timeout: 30000\n- openLink: fhr-e2e://engines-selftest\n'],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 60)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found exactly once\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.replace(old, () => neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
