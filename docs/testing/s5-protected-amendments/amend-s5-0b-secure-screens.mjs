#!/usr/bin/env node
// Amendment to a PROTECTED test (STORY-078 AC5, screen level), qa-lead decision for S5-0b (20 Dec 2026). The test pinned the exact list of secure screens (nine names). S5-0b adds the 33 names of
// slices 5 and 6, and every later slice will add more, so an exact list would need an amendment each time. The rule it protects is now carried by two stronger checks in
// apps/mobile/test/STORY-078.secure-screens-slices-5-6.test.ts: (1) the screens that are NOT secure are exactly a closed list of nine, so a new screen is secure by default; (2) every named
// slice 5 and 6 screen is secure. Here the nine existing names must still be secure (no loosening of what was protected).
//
//   node docs/testing/s5-protected-amendments/amend-s5-0b-secure-screens.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s5-0b-secure-screens.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'apps/mobile/test/STORY-078.secure-screens.test.ts';
const old = "    expect([...SECURE_SCREENS].sort()).toEqual(['aboutYou', 'activity', 'family', 'gate', 'home', 'lock', 'more', 'settings', 'settingsPrivacy']);";
const neu = "    // the nine screens of slices 1 to 3 stay secure; the set may grow (slices 4 to 6 add names) and its closed counterpart, the list of screens that are NOT secure, is in STORY-078.secure-screens-slices-5-6.test.ts\n" +
  "    for (const s of ['aboutYou', 'activity', 'family', 'gate', 'home', 'lock', 'more', 'settings', 'settingsPrivacy'] as ScreenName[]) expect(SECURE_SCREENS.has(s), s).toBe(true);\n" +
  "    for (const s of ['boot', 'signin', 'inviteOnly', 'useInvite', 'policy', 'invite', 'problem', 'consent', 'joining'] as ScreenName[]) expect(SECURE_SCREENS.has(s), s).toBe(false);";

const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => neu));
process.stdout.write(`amended ${file}\n`);
