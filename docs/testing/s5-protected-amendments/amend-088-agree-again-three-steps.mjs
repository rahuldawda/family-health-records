#!/usr/bin/env node
// Amendment to a PROTECTED flow (STORY-088 AC12), for the qa-lead to approve (team lead, 24 Dec 2026). One step is dropped, no assertion.
// Cause (PR 170, job 159136939151): since STORY-110 a member who agrees again has three steps; "Continue" on the third records the agreement and opens Home. The fourth step ("consent-acknowledge",
// the notice about not being a medical device) belongs to the first consent only. The screen dump at the failure is Home. STORY-110-agree-again.yaml ends the same way.
// The flow still has to reach Home after the last "Continue".
//
//   node docs/testing/s5-protected-amendments/amend-088-agree-again-three-steps.mjs --check
//   node docs/testing/s5-protected-amendments/amend-088-agree-again-three-steps.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/mobile/STORY-088-delete-account.yaml';
const home = '- extendedWaitUntil:\n    visible:\n      id: home-title\n    timeout: 30000\n';
const old = `- scrollUntilVisible:\n    element:\n      id: consent-acknowledge\n    direction: DOWN\n    timeout: 20000\n- tapOn:\n    id: consent-acknowledge\n${home}`;
const next = `# agreeing again has three steps (STORY-110): this "Continue" records it and opens Home\n${home}`;
const text = readFileSync(resolve(root, file), 'utf8');
const n = text.split(old).length - 1;
if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}. Nothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: the fourth step is found exactly once\n'); process.exit(0); }
writeFileSync(resolve(root, file), text.replace(old, () => next));
process.stdout.write(`amended ${file}\n`);
