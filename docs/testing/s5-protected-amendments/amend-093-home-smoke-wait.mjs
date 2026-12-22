#!/usr/bin/env node
// Amendment to a PROTECTED web spec (STORY-093 home smoke, e2e/web), qa-lead, 22 Dec 2026, for the team lead to apply on the fast path (a wait; no assertion is changed).
// Why: the test "has a main landmark with a tagline and no console errors" reads `main.innerText()` as soon as `main` is visible. Since S5-B5 a `main` also exists on the disclaimer checking screen, which shows
// "Loading... Emergency card" until the acknowledgement read answers; Firefox is slower there, so the text read was the checking screen's (CI shard 3). The real readiness signal of Home is `home-title`
// (the other tests of the file wait for it before reading): the test now waits for it first. The tagline assertion and the no-console-errors assertion are unchanged.
// The other STORY-093 tests were checked for the same pattern: those that read text wait on `home-title` or on a locator assertion with retry before reading (heading, home-pages, the en-XA tests), so none needs a change.
//
//   node docs/testing/s5-protected-amendments/amend-093-home-smoke-wait.mjs --check
//   node docs/testing/s5-protected-amendments/amend-093-home-smoke-wait.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-093-home-smoke.spec.ts';

const OLD = "      await expect(main).toBeVisible();\n      const text = (await main.innerText()).replace(/\\s+/g, ' ').trim();\n";
const NEW = "      await expect(main).toBeVisible();\n      await expect(page.getByTestId('home-title')).toBeVisible();   // Home is ready (S5-B5: the disclaimer checking screen is a `main` too)\n      const text = (await main.innerText()).replace(/\\s+/g, ' ').trim();\n";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: the old text occurs ${n} times, not once. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
