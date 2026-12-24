#!/usr/bin/env node
// Amendment to ONE PROTECTED test (STORY-087 AC10, OD-037; for the qa-lead to approve): the download now reads `change_history` as well, so the fake server of the
// sign-export tests must answer that read (an empty list, like the other two). Test data only: no assertion changes.
//   node docs/testing/s5-protected-amendments/amend-s113-sign-client-history.mjs --check
//   node docs/testing/s5-protected-amendments/amend-s113-sign-client-history.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const F = 'packages/core/test/STORY-087.sign-client.test.ts';
const OLD = "if (url.includes('/rest/v1/lab_values') || url.includes('/rest/v1/activity_log')) return j([]);";
const NEW = "if (url.includes('/rest/v1/lab_values') || url.includes('/rest/v1/activity_log') || url.includes('/rest/v1/change_history')) return j([]);";
const text = readFileSync(resolve(root, F), 'utf8');
const n = text.split(OLD).length - 1;
if (n !== 1) { process.stderr.write(`${F}: expected the old text exactly once, found ${n} (already amended?). Nothing was changed.\n`); process.exit(1); }
if (process.argv.includes('--check')) { process.stdout.write('ok: the old text is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, F), text.replace(OLD, () => NEW));
process.stdout.write(`amended ${F}\n`);
