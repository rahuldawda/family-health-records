#!/usr/bin/env node
// Amendment to ONE PROTECTED Playwright spec (react-developer, 22 Dec 2026, for the qa-lead and the team lead to approve; nothing is weakened).
//  e2e/web/STORY-026-trend-chart.spec.ts "one read path": `storageDump` also records `location.href` and `document.title`, and the test compares the dump before sign-in's first page (`/`, title
//  "Family Health Records") with the dump after the Cholesterol chart is open (`/trends`, title "Cholesterol - Family Health Records"). Those two differ in any app that has a Trends page, so the
//  assertion can never hold. The claim is "the four storages and the cookies hold nothing new": it is kept, on the storages and cookies only (the address and title are removed from both sides).
//   node docs/testing/s5-protected-amendments/amend-b7-storage-dump-address.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b7-storage-dump-address.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-026-trend-chart.spec.ts';
const OLD = "  expect(await storageDump(page), 'the four storages and the cookies hold nothing new').toBe(before);\n";
const NEW = "  const stores = (d: string) => JSON.stringify({ ...JSON.parse(d), href: null, title: null });\n  expect(stores(await storageDump(page)), 'the four storages and the cookies hold nothing new').toBe(stores(before));\n";
const path = resolve(root, file);
const src = readFileSync(path, 'utf8');
const n = src.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text once, found ${n}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(path, src.replace(OLD, () => NEW));
process.stdout.write(`amended ${file}\n`);
