#!/usr/bin/env node
// qa-lead amendment for STORY-120 (PR #166). Not applied by its author.
//   node docs/testing/s5-protected-amendments/amend-120-loading-line.mjs --check   # report only
//   node docs/testing/s5-protected-amendments/amend-120-loading-line.mjs           # apply (team lead)
//
// STORY-120 AC6 and NAVIGATION rule 11: until the summary, the count and "who may add" have answered, Home shows one
// line, "Loading results...", and the results are mounted but hidden. So the summary's own "summary-loading" is in the
// page and not seen. That has two effects on protected tests:
//   1. STORY-028 expected summary-loading to be seen while a read is held. The line to see is now Home's one.
//   2. A wait for "summary-loading is gone / not visible" can pass before anything has loaded, so the "not there"
//      checks that follow it prove nothing. Each such place gets a wait for the drawn Home first. Nothing is removed.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const check = process.argv.includes('--check');
const root = fileURLToPath(new URL('../../../', import.meta.url));

const LOADING = "await expect(T(page, 'summary-loading')).toHaveCount(0);";
const DRAWN = "await expect(T(page, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn";

/** [file, old, new, expected number of matches] */
const edits = [
  // ---- STORY-028 web: the held read, on switching person and on first load
  ['e2e/web/STORY-028-health-summary.spec.ts',
    'the button shows the new name at once, summary-loading reappears and not one card',
    'the button shows the new name at once, the loading line comes back and not one card', 1],
  ['e2e/web/STORY-028-health-summary.spec.ts',
    "  await expect(T(page, 'summary-loading')).toBeVisible();\n  expect(await cardIds(page), 'no card of the previous person while the new read is held').toEqual([]);",
    "  await expect(T(page, 'home-results-loading')).toBeVisible(); // STORY-120 AC6: the one line of Home\n  await expect(T(page, 'summary-loading'), 'one loading line, not two').toBeHidden();\n  await expect(T(page, 'summary'), 'the results stay out of sight while the new read is held').toBeHidden();\n  expect(await cardIds(page), 'no card of the previous person while the new read is held').toEqual([]);", 1],
  ['e2e/web/STORY-028-health-summary.spec.ts',
    "  await expect(T(page, 'summary-loading')).toBeVisible();\n  expect(await cardIds(page)).toEqual([]);",
    "  await expect(T(page, 'home-results-loading')).toBeVisible(); // STORY-120 AC6: the one line of Home\n  await expect(T(page, 'summary-loading'), 'one loading line, not two').toBeHidden();\n  await expect(T(page, 'summary')).toBeHidden();\n  expect(await cardIds(page)).toEqual([]);", 1],

  // ---- STORY-013 web: "no card" must be checked on a drawn Home
  ['e2e/web/STORY-013-routing.spec.ts',
    `  ${LOADING}\n  await expect(T(page, 'review-card')).toHaveCount(0); // state 3`,
    `  ${DRAWN}\n  ${LOADING}\n  await expect(T(page, 'review-card')).toHaveCount(0); // state 3`, 1],
  ['e2e/web/STORY-013-routing.spec.ts',
    "  await expect(T(vp, 'summary-loading')).toHaveCount(0);",
    "  await expect(T(vp, 'summary')).toBeVisible(); // STORY-120: seen only once Home's results are drawn\n  await expect(T(vp, 'summary-loading')).toHaveCount(0);", 1],
  ['e2e/web/STORY-013-routing.spec.ts',
    `  await signInAs(page, 'member');\n  ${LOADING}`,
    `  await signInAs(page, 'member');\n  ${DRAWN}\n  ${LOADING}`, 1],

  // ---- STORY-014 web: the same, on first load and after switching person
  ['e2e/web/STORY-014-value-review.spec.ts',
    `  await signInAs(page, 'viewer');\n  ${LOADING}\n  await expect(T(page, 'review-card')).toHaveCount(0);`,
    `  await signInAs(page, 'viewer');\n  ${DRAWN}\n  ${LOADING}\n  await expect(T(page, 'review-card')).toHaveCount(0);`, 1],
  ['e2e/web/STORY-014-value-review.spec.ts',
    `await pickPerson(page, w.fam.owner.profileId, w.ownerName);\n  ${LOADING}\n  await expect(T(page, 'review-card')).toHaveCount(0);`,
    `await pickPerson(page, w.fam.owner.profileId, w.ownerName);\n  ${DRAWN}\n  ${LOADING}\n  await expect(T(page, 'review-card')).toHaveCount(0);`, 1],

  // ---- Android: inside the hidden results "summary-loading" is never visible, so these waits passed at once
  ['e2e/mobile/STORY-028-health-summary-calm.yaml',
    '      text: "Showing: ${MANY_NAME}"\n    timeout: 30000\n- extendedWaitUntil:\n    notVisible:\n      id: summary-loading',
    '      text: "Showing: ${MANY_NAME}"\n    timeout: 30000\n# STORY-120: the summary is seen only once the results of this person are drawn\n- extendedWaitUntil:\n    visible:\n      id: summary\n    timeout: 30000\n- extendedWaitUntil:\n    notVisible:\n      id: summary-loading', 1],
  ['e2e/mobile/STORY-089-same-version.yaml',
    '- extendedWaitUntil:\n    notVisible:\n      id: summary-loading',
    '# STORY-120: the one line of Home is there until its results are drawn\n- extendedWaitUntil:\n    notVisible:\n      id: home-results-loading\n    timeout: 30000\n- extendedWaitUntil:\n    notVisible:\n      id: summary-loading', 1],
];

const files = new Map();
const problems = [];
for (const [file, from, to, expected] of edits) {
  if (!files.has(file)) files.set(file, readFileSync(root + file, 'utf8'));
  const text = files.get(file);
  const found = text.split(from).length - 1;
  if (found !== expected) problems.push(`${file}: expected ${expected}, found ${found}: ${JSON.stringify(from.slice(0, 90))}`);
  else files.set(file, text.split(from).join(to));
}
if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\n`);
  process.stderr.write('Nothing was changed.\n');
  process.exit(1);
}
if (check) process.stdout.write(`check ok: ${edits.length} edits in ${files.size} files would apply\n`);
else {
  for (const [file, text] of files) writeFileSync(root + file, text);
  process.stdout.write(`applied: ${edits.length} edits in ${files.size} files\n`);
}
