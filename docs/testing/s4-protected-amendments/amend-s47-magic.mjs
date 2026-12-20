#!/usr/bin/env node
// Slice 4 amendment to PROTECTED S4-7 test files (security review: complete-upload checks a file's first bytes against its declared type, ASVS 5.2.2), prepared by the qa-lead
// for the team lead's fast path. Test data only: the round-trip fixtures upload random bytes declared as application/pdf, which complete-upload must now refuse, so those
// bytes get a real PDF start (`%PDF-`, then random bytes). A new helper `pdfBytes(n)` in helpers/storage.ts does that. Only the PDF type is ever completed in these tests
// (the other declared types in STORY-063 are only passed to create-upload), so no JPEG or PNG fixture is needed.
// One case is added: a file declared as a PDF whose bytes do not start with `%PDF-` (size and hash are right, so only the type is wrong) is refused by complete-upload with
// 409 {error: 'upload_invalid'}, and the row stays 'uploading'. No existing assertion is removed or weakened.
//
//   node docs/testing/s4-protected-amendments/amend-s47-magic.mjs --check   # verify every old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-s47-magic.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const T = 'backend/supabase/functions/tests/';

const newCase = `  it('STORY-063 complete-upload: a file declared as a PDF whose bytes do not start with %PDF- is 409 upload_invalid (size and hash are right), and the row stays "uploading"', async () => {
    const notPdf = Buffer.concat([Buffer.from('MZ-not-a-pdf-'), randomBytes(200)]);
    const created = await readJson(await createUpload(w.O, uploadReq(s.pO, notPdf, 'application/pdf')));
    const put = await fetch(String(created.url), { method: 'PUT', body: new Uint8Array(notPdf), headers: { 'content-type': 'application/pdf' } });
    expect(put.status).toBeLessThan(300);
    const res = await completeUpload(w.O, created.document_id);
    expect(res.status, 'the declared type does not match the first bytes').toBe(409);
    expect(await res.json()).toEqual({ error: 'upload_invalid' });
    expect(await db.rows(\`select status from public.documents where id = '\${created.document_id}'\`)).toEqual([['uploading']]);
  });
`;

const files = {
  [`${T}helpers/storage.ts`]: [
    {
      old: "export const createUpload =",
      new: "/** n bytes that start like a PDF (`%PDF-`), then random: what complete-upload accepts for a file declared as application/pdf (first-bytes check, ASVS 5.2.2). */\nexport const pdfBytes = (n: number): Buffer => Buffer.concat([Buffer.from('%PDF-'), randomBytes(n - 5)]);\nexport const createUpload =",
    },
  ],
  [`${T}STORY-063.signed-urls.int.test.ts`]: [
    { old: "import { completeUpload, createUpload, parts,", new: "import { completeUpload, createUpload, parts, pdfBytes," },
    { old: "    const bytes = randomBytes(2048);\n", new: "    const bytes = pdfBytes(2048);\n" },
    { old: "    const good = randomBytes(300);\n", new: "    const good = pdfBytes(300);\n" },
    { old: "body: new Uint8Array(randomBytes(300)) });", new: "body: new Uint8Array(pdfBytes(300)) });" },
    { old: "    const bytes = randomBytes(128);\n", new: "    const bytes = pdfBytes(128);\n" },
    {
      old: "    expect((await completeUpload(w.O2, b.document_id)).status, 'another family').toBe(404);\n  });\n",
      new: "    expect((await completeUpload(w.O2, b.document_id)).status, 'another family').toBe(404);\n  });\n\n" + newCase,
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
