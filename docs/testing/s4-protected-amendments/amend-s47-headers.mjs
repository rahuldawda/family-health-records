#!/usr/bin/env node
// Slice 4 amendment to PROTECTED S4-7 test files (security fix H1 and finding L7), prepared by the qa-lead for the team lead's fast path.
// Upload links now sign `content-length` and `content-type`, and create-upload answers `headers: {content-type}`, which the client must send with the PUT. The PUTs in
// STORY-063.signed-urls.int.test.ts that sent no content type are refused by the signed link, so the "same size, other bytes: the hash differs" case got its 409 from an object
// that never arrived, not from the hash check (L7); the expired-link case would also have been refused for the wrong reason. A new helper `putFile(created, bytes)` in
// helpers/storage.ts PUTs the bytes with the headers the answer names; every PUT in that file now uses it. Test steps only: no expectation changes (the hash case still expects
// 409 upload_invalid and a row that stays "uploading", and now really reaches the hash check; the expired link is still refused, now only because it expired).
// STORY-063.storage-hardening.int.test.ts is left alone: its PUTs set their headers on purpose (it is the test that pins what the provider refuses).
//
//   node docs/testing/s4-protected-amendments/amend-s47-headers.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-s47-headers.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/functions/tests/';

const files = {
  [`${T}helpers/storage.ts`]: [
    {
      old: "export const completeUpload =",
      new: "/** PUTs the bytes to the link of a create-upload answer, with the headers the answer says to send (the link signs content-type and content-length; S4-7 H1). Returns the provider's response. */\n"
        + "export const putFile = (created: Record<string, unknown>, bytes: Buffer) => fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes), headers: (created.headers ?? {}) as Record<string, string> });\n"
        + "export const completeUpload =",
    },
  ],
  [`${T}STORY-063.signed-urls.int.test.ts`]: [
    { old: "parts, pdfBytes,", new: "parts, pdfBytes, putFile," },
    {
      old: "    const put = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes), headers: { 'content-type': 'application/pdf' } });\n    expect(put.status).toBeLessThan(300);\n    const done",
      new: "    const put = await putFile(created, bytes);\n    expect(put.status).toBeLessThan(300);\n    const done",
    },
    {
      old: "    const url = String(created.url);\n    if (E().ttl > 10)",
      new: "    if (E().ttl > 10)",
    },
    {
      old: "const late = await fetch(url, { method: 'PUT', body: new Uint8Array(bytes) });",
      new: "const late = await putFile(created, bytes);",
    },
    {
      old: "await fetch(String(a.url), { method: 'PUT', body: new Uint8Array(pdfBytes(300)) });",
      new: "await putFile(a, pdfBytes(300));",
    },
    {
      old: "const put = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(notPdf), headers: { 'content-type': 'application/pdf' } });",
      new: "const put = await putFile(created, notPdf);",
    },
    {
      old: "await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes) });\n    await completeUpload(w.O, created.document_id);",
      new: "await putFile(created, bytes);\n    await completeUpload(w.O, created.document_id);",
    },
  ],
};

let bad = 0;
const out = [];
for (const [file, edits] of Object.entries(files)) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of edits) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${e.old.slice(0, 70)}\n`); bad++; continue; }
    text = text.replace(e.old, () => e.new);
  }
  out.push([file, text]);
}
if (bad) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
if (check) { process.stdout.write(`ok: every old text is found exactly once (${out.length} files)\n`); process.exit(0); }
for (const [file, text] of out) { writeFileSync(resolve(root, file), text); process.stdout.write(`amended ${file}\n`); }
