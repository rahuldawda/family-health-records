#!/usr/bin/env node
// Amendment for the sidebar the owner asked for on 1 Jan 2027 (react-engineer; branch feat/sidebar-and-invite; STORY-121).
// Three places; the qa-lead reviews both because what is measured changes. Nothing is added, removed or skipped.
//   - e2e/web/STORY-073-large-text: "rail" was read from the navigation itself (fixed, top 0). The navigation now stands inside the sidebar, under the button
//     "Hide words", so the same three facts (pinned, at the top of the window, less than half as wide) are read from the sidebar. The old lines stay.
//     `sticky` alone does not prove that it is pinned, so "rail" is asked again after the page has scrolled (qa-lead, 1 Jan 2027).
//     In the same file "every tab word is on one line, none is clipped" measured the first `span` of a tab, which is the icon; it now measures the word, the last one (qa-lead).
//   - e2e/web/STORY-066-create-invite, the STORY-065 AC10 test: the person who is signed in now stands in the sidebar, so "the owner's name is not on the page"
//     becomes "not in the page's content" (`main`, which must hold the picker). The caregiver and the child are still looked for on the whole page (qa-lead).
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
    ["const word = el.querySelector('span')!;", "const word = el.querySelector('span:last-of-type')!; // the word; the first span is the icon", 1],
    [
      "      expect(await modeOf(page)).toBe(mode);\n",
      "      expect(await modeOf(page)).toBe(mode);\n"
        + "      if (mode === 'rail') { // it stays while a long page scrolls\n"
        + "        await page.evaluate(() => { document.querySelector('main')!.style.minHeight = '300vh'; window.scrollTo(0, document.body.scrollHeight); });\n"
        + "        expect(await page.evaluate(() => window.scrollY), 'the page scrolled').toBeGreaterThan(400);\n"
        + "        expect(await modeOf(page)).toBe('rail');\n"
        + "      }\n",
      1,
    ],
  ]],
  ['e2e/web/STORY-066-create-invite.spec.ts', [
    [
      "    for (const other of [WHO.owner.name, WHO.caregiver.name, 'Kiran Kid']) await expect(page.getByText(other)).toHaveCount(0);\n",
      "    for (const other of [WHO.caregiver.name, 'Kiran Kid']) await expect(page.getByText(other)).toHaveCount(0);\n"
        + "    const main = page.locator('main'); await expect(main.getByText('Zed Elder')).not.toHaveCount(0); // the picker is in here\n"
        + "    await expect(main.getByText(WHO.owner.name)).toHaveCount(0); // the sidebar names the signed-in person (STORY-121)\n",
      1,
    ],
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
