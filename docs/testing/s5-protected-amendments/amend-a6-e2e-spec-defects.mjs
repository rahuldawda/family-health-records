#!/usr/bin/env node
// Amendments to TWO PROTECTED web e2e specs (qa-lead, 21 Dec 2026), #93 (S5-A6): two defects of the specs themselves, found by the first Chromium run, no change of intent.
//  1. e2e/web/STORY-001-upload-two-files.spec.ts: psql prints a boolean as `t`, the spec expected 'true'. The query now casts the boolean to text, so the spec compares what it means (added by the owner).
//  2. e2e/web/STORY-006-optimise.spec.ts, R6 "no hash in any request URL": the storage PUT URL carries a 64-hex SigV4 signature (X-Amz-Signature) which is not a file hash. The generic 64-hex scan now ignores the two SigV4
//     query parameters X-Amz-Signature and X-Amz-Credential only, and a second check looks for the FILE's own hashes (the sha256 of the picked file and of the stored copy) anywhere in every URL, signature included.
//     So the check does not weaken: a leaked file hash is still caught in any parameter, in the path, or in a fragment.
//
//   node docs/testing/s5-protected-amendments/amend-a6-e2e-spec-defects.mjs --check
//   node docs/testing/s5-protected-amendments/amend-a6-e2e-spec-defects.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'e2e/web/STORY-001-upload-two-files.spec.ts', edits: [
    ["uploaded_by = '${fam.owner.userId}', object_key::text", "(uploaded_by = '${fam.owner.userId}')::text, object_key::text"],
  ] },
  { file: 'e2e/web/STORY-006-optimise.spec.ts', edits: [
    ["    for (const s of w.sent) { expect(HEX64.test(s.url), `${s.kind} URL has no hash`).toBe(false); const text",
     "    const storedBody = w.sent.find((s) => s.kind === 'put')!.body!; const fileHashes = [sha(Buffer.from(hostileE1())), sha(storedBody)];\n"
     + "    for (const s of w.sent) {\n"
     + "      const u = new URL(s.url); for (const k of [...u.searchParams.keys()]) if (/^x-amz-(signature|credential)$/i.test(k)) u.searchParams.delete(k); // a SigV4 signature is 64 hex characters and is not a file hash\n"
     + "      expect(HEX64.test(u.href), `${s.kind} URL has no hash`).toBe(false); for (const h of fileHashes) expect(decodeURIComponent(s.url).toLowerCase(), `${s.kind} URL holds no hash of the file`).not.toContain(h);\n"
     + "      const text"],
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
