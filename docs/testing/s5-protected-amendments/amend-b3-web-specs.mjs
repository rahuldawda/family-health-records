#!/usr/bin/env node
// Amendments to TWO PROTECTED web e2e specs (qa-lead, 21 Dec 2026), #92 (S5-B3), both spec issues, not app issues:
//  1. e2e/web/STORY-073-calm-shell.spec.ts line 53 asked that Calm Home show neither "Show Doctor" nor "Emergency card". STORY-073 AC5 now says Calm Home shows the "Emergency card" entry (S5-B3, the plan's "Calm entry").
//     "Show Doctor" stays off (Doctor Mode is slice 6); the emergency card line is replaced by: exactly one `home-emergency` button.
//  2. e2e/web/STORY-051-emergency-card.spec.ts, the offline case: Chromium answers a reload offline with its own error page, so the app never runs, and the only way to make one appear would be a service worker, which
//     ADR-006 item 8 and security R8 forbid. The web design says a card already on screen stays in memory, and a NEW visit offline cannot show it. So: go offline WITHOUT reloading, the card stays; go back to Home and
//     open the card again: the page says the web needs a connection and holds no card text (AC5: the web has no offline mode in the MVP).
//
//   node docs/testing/s5-protected-amendments/amend-b3-web-specs.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-web-specs.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'e2e/web/STORY-073-calm-shell.spec.ts', edits: [
    ["      await expect(page.getByText(/show doctor|emergency card/i)).toHaveCount(0);\n",
     "      await expect(page.getByText(/show doctor/i)).toHaveCount(0);\n      await expect(page.getByTestId('home-emergency')).toHaveCount(1); // STORY-073 AC5: Calm Home has the \"Emergency card\" entry, once\n"],
  ] },
  { file: 'e2e/web/STORY-051-emergency-card.spec.ts', edits: [
    ["test('STORY-051 AC5 offline, a reload cannot show the card: the page says the web needs a connection and holds no card text'", "test('STORY-051 AC5 offline, a new visit cannot show the card: the page says the web needs a connection and holds no card text'"],
    ["    await context.setOffline(true);\n    await page.reload().catch(() => {});\n    await expect(page.getByTestId('ec-offline-web')).toBeVisible();\n",
     "    // the card already on screen stays in memory; a NEW visit offline cannot show it. No reload: offline Chromium answers a reload with its own error page, and a service worker is not allowed (ADR-006 item 8).\n"
     + "    await context.setOffline(true);\n    await expect(page.getByTestId('ec-card')).toBeVisible();\n    await page.goBack();\n    await page.getByTestId('home-emergency').click();\n"
     + "    await expect(page.getByTestId('ec-offline-web')).toBeVisible();\n    await expect(page.getByTestId('ec-call')).toHaveCount(0);\n"],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old] of j.edits) { const n = text.split(old).length - 1; if (n !== 1) problems.push(`${j.file}: expected the old text once, found ${n}: ${old.slice(0, 70)}`); }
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
