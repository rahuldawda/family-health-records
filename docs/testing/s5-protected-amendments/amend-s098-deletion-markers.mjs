#!/usr/bin/env node
// Amendment to ONE PROTECTED test (STORY-098 AC8, security design of 23 Dec 2026; for the qa-lead to approve): a withdrawn managed profile is now claimed and
// gets a tombstone BEFORE its files and rows go (tombstones/profile-<id>.json), and the job also finishes claimed under-18 refusals. So the fake world needs the
// three new steps, and the profile case expects claim, tombstone, files, purge. No other assertion changes.
//   node docs/testing/s5-protected-amendments/amend-s098-deletion-markers.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s098-deletion-markers.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'backend/supabase/functions/tests/STORY-088.deletion-sequence.int.test.ts';
const EDITS = [
  ["    purgeProfile: async (id: string) => { calls.push(`purgeP:",
    "    claimProfile: async (id: string) => { calls.push(`claim:${id.slice(-1)}`); return true; },\n    listRefusalsDue: async () => [] as string[],\n    completeRefusal: async () => true,\n    purgeProfile: async (id: string) => { calls.push(`purgeP:"],
  ["'STORY-088 AC4 a withdrawn profile: its files, then the purge; no tombstone (a profile is not an account)'",
    "'STORY-088 AC4, STORY-098 AC8 a withdrawn profile: claimed, its tombstone, its files, then the purge'"],
  ["expect(w.calls).toEqual(['listAccounts', 'listProfiles', 'objectsP:7', `delete:r2:${KEY(7, 1).slice(-2)}`, 'purgeP:7', 'overdue']);\n    expect(w.tombstones).toEqual([]);",
    "expect(w.calls).toEqual(['listAccounts', 'listProfiles', 'claim:7', 'tombstone:7', 'objectsP:7', `delete:r2:${KEY(7, 1).slice(-2)}`, 'purgeP:7', 'overdue']);\n    expect(w.tombstones.map((t) => [t.key, JSON.parse(t.body)])).toEqual([[`tombstones/profile-${PRO(7)}.json`, { profile_id: PRO(7), at: NOW.toISOString() }]]);"],
];
let text = readFileSync(resolve(root, F), 'utf8');
const n = EDITS.map(([old]) => text.split(old).length - 1);
if (n.some((c) => c !== 1)) { process.stderr.write(`${F}: expected each old text exactly once, found ${n.join(', ')} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write(`ok: all ${EDITS.length} old texts are found exactly once\n`); process.exit(0); }
for (const [old, next] of EDITS) text = text.replace(old, () => next);
writeFileSync(resolve(root, F), text);
process.stdout.write(`amended ${F}\n`);
