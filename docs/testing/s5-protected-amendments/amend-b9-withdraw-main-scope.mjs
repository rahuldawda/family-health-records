#!/usr/bin/env node
// Amendment to ONE PROTECTED assertion (qa-lead, 22 Dec 2026, team lead ruling): the withdraw-consent spec (STORY-101 AC9) checks that a withdrawn person's page offers no
// "reports|emergency card|show doctor|edit details|invite" action, with a page-wide getByText. The app-wide nav bar now has a "Reports" item (nav-reports, S5-B9's approved design): navigation, not an
// action offered for the withdrawn person. The check is scoped to the page content, the `main` landmark (apps/web/src/PersonScreen.tsx renders the person page inside <main className="page">), so the
// words are still forbidden anywhere on the person's page. Same pattern, same count of 0; only the scope narrows from the whole page to its content.
//   node docs/testing/s5-protected-amendments/amend-b9-withdraw-main-scope.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b9-withdraw-main-scope.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const F = 'e2e/web/STORY-101-withdraw-consent.spec.ts';
const old = "await expect(page.getByText(/reports|emergency card|show doctor|edit details|invite/i)).toHaveCount(0);";
const neu = "await expect(page.getByRole('main').getByText(/reports|emergency card|show doctor|edit details|invite/i)).toHaveCount(0); // the page content; the app-wide nav bar has a Reports item (S5-B9)";
const text = readFileSync(resolve(root, F), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${F}: expected the old text exactly once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(old, () => neu));
process.stdout.write(`amended ${F}\n`);
