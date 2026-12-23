#!/usr/bin/env node
// Amendment to a PROTECTED STORY-006 core test, qa-lead, 23 Dec 2026. CHANGED ASSERTION. LOST-ANSWERS (docs/design/contracts, section 0): the app says "nothing was saved" only when it knows it.
// The port's `complete` answers 'ready', 'invalid' or 'failed' (packages/core/src/family-api.ts). 'invalid' is the 409 upload_invalid refusal: the row stays `uploading`, so nothing was added,
// and the test KEEPS save_failed for it. 'failed' is every other answer, and a gateway error can arrive after the row became `ready`: the code is `unconfirmed`, and the next press asks about
// the same document before anything new is made. (400, 401, 403 and 404 also come before the row changes, but the port folds them into 'failed', so it cannot be said for them.)
//
//   node docs/testing/s5-protected-amendments/amend-006-first-complete-unsure.mjs --check
//   node docs/testing/s5-protected-amendments/amend-006-first-complete-unsure.mjs [--root <dir>]
// Apply together with the product change (packages/core/src/extraction/upload-job.ts): it fails until then.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const at = argv.indexOf('--root');
const root = at >= 0 ? resolve(argv[at + 1]) : resolve(import.meta.dirname, '../../..');
const file = 'packages/core/test/STORY-006.single-copy.test.ts';

const added = `  it('STORY-006 R4 when the first complete answers "failed" the report may be saved: the code is unconfirmed, nothing is retried, and the next press asks about that same document before anything new is made', async () => {
    const b = build({ complete: 'failed' }); const p = await prepareUpload(b.input as never, b.ports as never); if (!p.ok) throw new Error(p.code);
    expect(await p.commit()).toEqual({ ok: false, code: 'unconfirmed' });
    expect(b.calls.at(-1)).toBe('complete'); expect(b.calls.filter((c) => c === 'complete')).toHaveLength(1);
    b.ports.api.complete.mockResolvedValueOnce('ready' as never);
    expect(await p.commit()).toMatchObject({ ok: true, documentId: 'doc-1' });
    expect(b.calls.filter((c) => c === 'createUpload')).toHaveLength(1); expect(b.calls.filter((c) => c === 'put')).toHaveLength(1);
    expect(b.ports.api.complete.mock.calls).toEqual([['doc-1'], ['doc-1']]);
  });
`;
const marker = "  it('STORY-006 R4 a port that throws (a network failure) is";
const edits = [
  ["import { runUpload } from '../src/extraction/upload-job.ts';", "import { prepareUpload, runUpload } from '../src/extraction/upload-job.ts';"],
  [", ['complete fails', { complete: 'failed' }, 'complete']])", "])"],
  [marker, added + marker],
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const [from, to] of edits) {
  const n = text.split(from).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected ${JSON.stringify(from.slice(0, 70))} once, found ${n}. Nothing was changed.\n`); process.exit(1); }
  text = text.replace(from, () => to);
}
if (argv.includes('--check')) { process.stdout.write(`ok: all ${edits.length} old texts found once\n`); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
