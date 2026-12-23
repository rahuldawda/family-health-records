#!/usr/bin/env node
// Fix of FOUR PROTECTED test SET-UP helpers (devops-release, 23 Dec 2026; job 158323583078, PR #136): their requests go through `sendSetup`
// (e2e/support/setup-retry.ts), which repeats a request once when, and only when, the runtime answered without running our function
// (`WorkerAlreadyRetired`), and annotates it `fhr-flake`. No assertion changes: every status check below the calls is untouched, and the request
// functions the tests call themselves (`fn`, `prepare`, `redeem`, `call`) are not wrapped. The qa-lead may want setup-retry.ts protected too.
//
//   node docs/testing/s5-protected-amendments/amend-setup-worker-retired.mjs --check
//   node docs/testing/s5-protected-amendments/amend-setup-worker-retired.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const wrap = (name, call) => `await sendSetup('${name}', () => ${call})`;
const join = (access) => [
  ['await prepare(token, id, nonce);', `${wrap('prepare-invite', 'prepare(token, id, nonce)')};`],
  [`await redeem(${access}, token);`, `${wrap('redeem-invite', `redeem(${access}, token)`)};`],
];
const importAfter = (line, from) => [line, `${line}import { sendSetup } from '${from}';\n`];
const upload = "fn('create-upload', { profile_id: profileId, size: bytes.length, sha256: sha(bytes), source_sha256: sha(bytes), mime: 'application/pdf' }, auth)";
const complete = "fn('complete-upload', { document_id: c.document_id }, auth)";
const files = {
  'e2e/support/flow.ts': [
    ["import { IDENTITIES, mintViaHttp, type MintOptions } from './standin-oidc.ts';\n",
      "import { sendSetup } from './setup-retry.ts';\nimport { IDENTITIES, mintViaHttp, type MintOptions } from './standin-oidc.ts';\n"],
    ...join('session.access_token'),
  ],
  'backend/supabase/functions/tests/helpers/slice3.ts': [
    importAfter("import type { Db } from '../../../../../e2e/support/seed.ts';\n", '../../../../../e2e/support/setup-retry.ts'),
    ...join('s.accessToken'),
  ],
  'e2e/web/support/family.ts': [
    importAfter("import { IDS, TEXT_VERSIONS, randomToken, resetSql, type Db } from '../../support/seed.ts';\n", '../../support/setup-retry.ts'),
    ...join('session.access_token'),
  ],
  'e2e/web/support/export-world.ts': [
    importAfter("import { randomToken, type Db } from '../../support/seed.ts';\n", '../../support/setup-retry.ts'),
    [`await ${upload};`, `${wrap('create-upload', upload)};`],
    [`await ${complete};`, `${wrap('complete-upload', complete)};`],
  ],
};

const next = new Map();
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const [old, neu] of edits) {
    const n = text.split(old).length - 1;
    if (n !== 1) {
      process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${old.slice(0, 60)}\nNothing was changed.\n`);
      process.exit(1);
    }
    text = text.replace(old, () => neu);
  }
  next.set(file, text);
}
if (check) {
  process.stdout.write(`ok: every old text found exactly once in ${next.size} files\n`);
  process.exit(0);
}
for (const [file, text] of next) writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${[...next.keys()].join(', ')}\n`);
