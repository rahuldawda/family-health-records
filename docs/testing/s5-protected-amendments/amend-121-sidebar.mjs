#!/usr/bin/env node
// Amendment for the sidebar the owner asked for on 1 Jan 2027 (react-engineer; branch feat/sidebar-and-invite; STORY-121).
// Two places; the qa-lead reviews both because what is measured changes. Nothing is added, removed or skipped.
//   - e2e/web/STORY-073-large-text: "rail" was read from the navigation itself (fixed, top 0). The navigation now stands inside the sidebar, under the button
//     "Hide words", so the same three facts (pinned, at the top of the window, less than half as wide) are read from the sidebar. The old lines stay.
//   - e2e/web/STORY-066-create-invite, the STORY-065 AC10 test: the person who is signed in now stands in the sidebar, so "the owner's name is not on the page"
//     becomes "not in the page's content" (`main`, where the picker is).
//
//   node docs/testing/s5-protected-amendments/amend-121-sidebar.mjs --check [--root <dir>]
//   node docs/testing/s5-protected-amendments/amend-121-sidebar.mjs [--root <dir>]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const check = args.includes('--check');
const root = args.includes('--root') ? resolve(args[args.indexOf('--root') + 1]) : resolve(import.meta.dirname, '../../..');

// [file, [[old, new, how often the old text is in the file]]]; applied in order
const PLAN = [
  ['e2e/web/STORY-073-large-text.spec.ts', [
    [
      "    const cs = getComputedStyle(nav);\n    if (cs.position !== 'fixed') return 'rows';\n",
      "    const side = nav.closest('.sidebar')!; // STORY-121: on a wide page the navigation stands in the sidebar, which is the pinned box; below that the sidebar has no box\n"
        + "    if (getComputedStyle(side).position === 'sticky' && side.getBoundingClientRect().top === 0 && side.getBoundingClientRect().width < window.innerWidth / 2) return 'rail';\n"
        + "    const cs = getComputedStyle(nav);\n    if (cs.position !== 'fixed') return 'rows';\n",
      1,
    ],
  ]],
  ['e2e/web/STORY-066-create-invite.spec.ts', [
    ["'Kiran Kid']) await expect(page.getByText(other)).toHaveCount(0);", "'Kiran Kid']) await expect(page.locator('main').getByText(other)).toHaveCount(0); // the signed-in person's name is in the sidebar (STORY-121)", 1],
  ]],
];

// every file is checked before the first one is written
const results = PLAN.map(([file, changes]) => {
  const path = resolve(root, file);
  let text = readFileSync(path, 'utf8');
  if (changes.every(([, next]) => text.includes(next))) return [file, path, null];
  for (const [old, next, times] of changes) {
    const found = text.split(old).length - 1;
    if (found !== times) { process.stderr.write(`${file}: expected ${JSON.stringify(old)} ${times} times, found it ${found} times; nothing written\n`); process.exit(1); }
    text = text.split(old).join(next);
  }
  return [file, path, text];
});
for (const [file, path, text] of results) {
  if (text === null) process.stdout.write(`already applied ${file}\n`);
  else if (check) process.stdout.write(`would change ${file}\n`);
  else { writeFileSync(path, text); process.stdout.write(`changed ${file}\n`); }
}
