#!/usr/bin/env node
// STORY-108 (A12) after merging main (STORY-006, #155). Lead's ruling: main's "save got no answer" behaviour wins.
// Usage: node docs/testing/s5-protected-amendments/amend-a12-lost-answer.mjs [--check]
//
// The main criteria that replace the old A12 assertions (main's protected tests are not touched):
//   M1 packages/core/test/STORY-006.complete-unconfirmed.test.ts
//      "complete is asked again with the same id"; silent or 'failed' twice => `unconfirmed`, "never nothing was added";
//      the next Save completes the same report, no second one; 'invalid' => the next Save makes a new one.
//   M2 apps/{web,mobile}/test/STORY-006.unsure-read-only.test.tsx
//      fields are locked while unsure, and the screen says upload.saveUnsure.
// Old -> new:
//   code `save_unknown`, kind 'unknown', upload.saveUnknown          -> `unconfirmed`, `unsure`, upload.saveUnsure (M1, M2)
//   uploadState read after a lost answer                              -> `complete` asked again with the same id (M1)
//   changed answers after a lost answer, `savedEarlier`               -> fields locked; the job ignores them (M2, M1)
//   a failed state => new upload                                      -> only 'invalid' makes a new upload (M1)
//   abandonUpload when the person or answers change                   -> only by Prepared.leave() (STORY-108.unsure-values)
//   one lost answer                                                   -> two: the first is retried inside the commit (M1)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
// [file, why, old, new]; each old text must be there exactly once
const edits = [
 [
  "packages/core/test/STORY-108.job-values.test.ts",
  "type and port: the job no longer reads the upload state (main: STORY-006 complete with no answer)",
  "type State = 'ready' | 'uploading' | 'gone' | 'unknown';\n",
  ""
 ],
 [
  "packages/core/test/STORY-108.job-values.test.ts",
  "same",
  "      uploadState: vi.fn(async (_id: string): Promise<State> => { calls.push('uploadState'); return 'uploading'; }),\n",
  ""
 ],
 [
  "packages/core/test/STORY-108.job-values.test.ts",
  "AC11: main STORY-006 \"complete with no answer\": unconfirmed, the same id is asked again, invalid is a definite not saved; fields are locked while unsure (STORY-006 unsure-read-only)",
  "describe('STORY-108 AC11 a lost answer to the last step', () => {\n  const lose = (b: ReturnType<typeof build>) => { b.ports.api.complete.mockImplementationOnce(async () => { b.calls.push('complete'); throw new TypeError('offline'); }); };\n\n  it('STORY-108 AC11 no answer at all: nobody can say nothing was added, whatever the server did', async () => {\n    const b = build(); lose(b);\n    expect(await b.run()).toEqual({ ok: false, code: 'save_unknown' });\n  });\n  it.each([['ready', 'ok'], ['uploading', 'save_failed'], ['unknown', 'save_unknown']] as const)('STORY-108 AC11 an error answer and the state is %s: %s', async (state, want) => {\n    const b = build(); b.ports.api.complete.mockResolvedValueOnce('failed'); b.ports.api.uploadState.mockResolvedValueOnce(state);\n    const r = await b.run();\n    expect(r.ok ? 'ok' : r.code).toBe(want);\n  });\n  it('STORY-108 AC11 an answer of invalid is a plain failure', async () => {\n    const c = build(); c.ports.api.complete.mockResolvedValueOnce('invalid');\n    expect(await c.run()).toEqual({ ok: false, code: 'save_failed' });\n    expect(c.calls).not.toContain('uploadState');\n  });\n  it('STORY-108 AC11 the next Save with the same answers finishes the first report: one report, values written once', async () => {\n    const b = build(); lose(b); const p = await b.prepare();\n    expect(await p.commit(answers())).toEqual({ ok: false, code: 'save_unknown' });\n    expect(await p.commit(answers())).toMatchObject({ ok: true, documentId: 'doc-1' });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.saveValues).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 AC11 offline on the next Save: still unknown, never \"nothing was added\", and nothing new is made', async () => {\n    const b = build(); lose(b); b.ports.api.uploadState.mockResolvedValue('unknown'); const p = await b.prepare();\n    await p.commit(answers());\n    b.ports.api.complete.mockRejectedValueOnce(new TypeError('offline'));\n    expect(await p.commit(answers())).toEqual({ ok: false, code: 'save_unknown' });\n    expect(await p.commit(answers({ docDate: null }))).toEqual({ ok: false, code: 'save_unknown' });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 AC11 changed answers and the first one had worked: no second report, and the person is told whose it is', async () => {\n    const b = build(); lose(b); const p = await b.prepare();\n    await p.commit(answers());\n    b.ports.api.uploadState.mockResolvedValueOnce('ready');\n    expect(await p.commit(answers({ personId: 'person-2' }))).toMatchObject({ ok: true, documentId: 'doc-1', savedEarlier: { profileId: 'person-1' } });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.complete).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 AC11 changed answers and the first one had not worked: it is left to expire, and the new answers are saved', async () => {\n    const b = build(); lose(b); const p = await b.prepare();\n    await p.commit(answers());\n    expect(await p.commit(answers({ docDate: '2026-06-15' }))).toMatchObject({ ok: true, documentId: 'doc-2' });\n    expect(b.rows[1]!.every((x) => x.document_id === 'doc-2' && x.taken_on === '2026-06-15')).toBe(true);\n  });\n});\n\n",
  "describe('STORY-108 AC11 a lost answer to the last step', () => {\n  // `complete` is asked twice inside one commit (STORY-006), so a lost answer is two silences\n  const silent = (b: ReturnType<typeof build>, times = 2) => { for (let i = 0; i < times; i++) b.ports.api.complete.mockImplementationOnce(async () => { b.calls.push('complete'); throw new TypeError('offline'); }); };\n\n  it('STORY-108 AC11 no answer at all: nobody can say nothing was added, whatever the server did', async () => {\n    const b = build(); silent(b);\n    expect(await b.run()).toEqual({ ok: false, code: 'unconfirmed' });\n    expect(b.ports.api.complete.mock.calls).toEqual([['doc-1'], ['doc-1']]);\n    expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();\n  });\n  it.each([['ready', 'ok'], ['failed', 'unconfirmed'], ['invalid', 'save_failed']] as const)('STORY-108 AC11 no answer, and the next Save is told %s: %s', async (answer, want) => {\n    const b = build(); silent(b); const p = await b.prepare();\n    await p.commit(answers());\n    b.ports.api.complete.mockResolvedValueOnce(answer);\n    const r = await p.commit(answers());\n    expect(r.ok ? 'ok' : r.code).toBe(want);\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 AC11 an answer of invalid is a plain failure', async () => {\n    const c = build(); c.ports.api.complete.mockResolvedValueOnce('invalid');\n    expect(await c.run()).toEqual({ ok: false, code: 'save_failed' });\n    expect(c.ports.api.complete).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 AC11 the next Save with the same answers finishes the first report: one report, values written once', async () => {\n    const b = build(); silent(b); const p = await b.prepare();\n    expect(await p.commit(answers())).toEqual({ ok: false, code: 'unconfirmed' });\n    expect(await p.commit(answers())).toMatchObject({ ok: true, documentId: 'doc-1', values: { state: 'saved', count: 2 } });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.saveValues).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 AC11 offline on the next Save: still unconfirmed, never \"nothing was added\", and nothing new is made', async () => {\n    const b = build(); silent(b, 4); const p = await b.prepare();\n    await p.commit(answers());\n    expect(await p.commit(answers())).toEqual({ ok: false, code: 'unconfirmed' });\n    expect(await p.commit(answers({ docDate: null }))).toEqual({ ok: false, code: 'unconfirmed' });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();\n  });\n  it('STORY-108 AC11 answers that differ while unsure change nothing: no second report, and the values stay with the person they were written for', async () => {\n    const b = build(); silent(b); const p = await b.prepare();\n    await p.commit(answers());\n    expect(await p.commit(answers({ personId: 'person-2' }))).toMatchObject({ ok: true, documentId: 'doc-1' });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1); expect(b.ports.api.saveValues).toHaveBeenCalledTimes(1);\n    expect(b.rows[0]!.every((x) => x.document_id === 'doc-1' && x.profile_id === 'person-1')).toBe(true);\n    expect(b.ports.api.complete.mock.calls.every((c) => c[0] === 'doc-1')).toBe(true);\n  });\n  it('STORY-108 AC11 a refused report is left behind: the next Save makes a new one with the answers given then', async () => {\n    const b = build(); silent(b); const p = await b.prepare();\n    await p.commit(answers());\n    b.ports.api.complete.mockResolvedValueOnce('invalid');\n    expect(await p.commit(answers())).toEqual({ ok: false, code: 'save_failed' });\n    expect(await p.commit(answers({ docDate: '2026-06-15' }))).toMatchObject({ ok: true, documentId: 'doc-2' });\n    expect(b.rows[1]!.every((x) => x.document_id === 'doc-2' && x.taken_on === '2026-06-15')).toBe(true);\n  });\n});\n\n"
 ],
 [
  "packages/core/test/STORY-108.job-values.test.ts",
  "L-c: abandonUpload is now called only by Prepared.leave() (STORY-108.unsure-values; main locks the fields while unsure, so the answers cannot change)",
  "describe('STORY-108 L-c an answer was lost and the person or the answers change', () => {\n  const lost = () => { const b = build(); b.ports.api.complete.mockImplementationOnce(async () => { b.calls.push('complete'); throw new TypeError('offline'); }); return b; };\n  it('STORY-108 the first upload is abandoned, and only then is another made', async () => {\n    const b = lost(); const p = await b.prepare(); await p.commit(answers()); b.calls.length = 0;\n    expect(await p.commit(answers({ personId: 'person-2' }))).toMatchObject({ ok: true });\n    expect(b.calls.slice(0, 4)).toEqual(['uploadState', 'abandonUpload', 'uploadState', 'createUpload']);\n    expect(b.ports.api.abandonUpload).toHaveBeenCalledWith('doc-1');\n  });\n  it('STORY-108 it finished while it was being abandoned: it is reported, and nothing is made', async () => {\n    const b = lost(); const p = await b.prepare(); await p.commit(answers());\n    b.ports.api.uploadState.mockResolvedValueOnce('uploading').mockResolvedValueOnce('ready');\n    b.ports.api.abandonUpload.mockResolvedValueOnce(false);\n    expect(await p.commit(answers({ personId: 'person-2' }))).toMatchObject({ ok: true, documentId: 'doc-1', savedEarlier: { profileId: 'person-1' } });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 it cannot be abandoned: nothing second is made, and nobody is told that nothing was added', async () => {\n    const b = lost(); const p = await b.prepare(); await p.commit(answers());\n    b.ports.api.abandonUpload.mockResolvedValueOnce(false);\n    expect(await p.commit(answers({ personId: 'person-2' }))).toEqual({ ok: false, code: 'save_unknown' });\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n});\n\n",
  "describe('STORY-108 L-c an answer was lost and the person leaves', () => {\n  const tick = () => new Promise((r) => setTimeout(r, 0));\n  const lost = () => { const b = build(); for (let i = 0; i < 2; i++) b.ports.api.complete.mockImplementationOnce(async () => { b.calls.push('complete'); throw new TypeError('offline'); }); return b; };\n  it('STORY-108 the unfinished upload is given up when the person leaves, and not before', async () => {\n    const b = lost(); const p = await b.prepare(); await p.commit(answers());\n    expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();\n    p.leave!(); await tick();\n    expect(b.ports.api.abandonUpload.mock.calls).toEqual([['doc-1']]);\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 it had finished after all: the next Save reports it, and leaving then gives nothing up', async () => {\n    const b = lost(); const p = await b.prepare(); await p.commit(answers());\n    expect(await p.commit(answers())).toMatchObject({ ok: true, documentId: 'doc-1' });\n    p.leave!(); await tick();\n    expect(b.ports.api.abandonUpload).not.toHaveBeenCalled();\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n  it('STORY-108 it cannot be given up: leaving is silent, nothing second is made, and nobody is told that nothing was added', async () => {\n    const b = lost(); const p = await b.prepare(); b.ports.api.abandonUpload.mockRejectedValueOnce(new TypeError('offline'));\n    expect(await p.commit(answers())).toEqual({ ok: false, code: 'unconfirmed' });\n    expect(() => p.leave!()).not.toThrow(); await tick();\n    expect(b.ports.api.createUpload).toHaveBeenCalledTimes(1);\n  });\n});\n\n"
 ],
 [
  "packages/core/test/helpers/saved-screen-job.ts",
  "savedEarlier is gone from the job (fields locked while unsure)",
  ", values: o.values, savedEarlier: o.savedEarlier !== undefined };",
  ", values: o.values };"
 ],
 [
  "apps/web/test/STORY-108.saved-screen-values.test.tsx",
  "failure kind 'unknown' is gone: main says a save with no answer with `unsure` and upload.saveUnsure",
  "  it.each([[undefined, 'saveFailed'], ['limit', 'saveLimit'], ['unknown', 'saveUnknown']] as const)('STORY-108 AC10 AC11 a failure of kind %s says %s', (failure, key) => {\n",
  "  it.each([[undefined, 'saveFailed'], ['limit', 'saveLimit']] as const)('STORY-108 AC10 AC11 a failure of kind %s says %s', (failure, key) => {\n"
 ],
 [
  "apps/web/test/STORY-108.saved-screen-values.test.tsx",
  "the replacing assertion for the unknown kind",
  "    expect(text(review({ failed: true, failure }), 'upload-save-failed')).toBe(cat[key]);\n  });\n",
  "    expect(text(review({ failed: true, failure }), 'upload-save-failed')).toBe(cat[key]);\n  });\n  it('STORY-108 AC11 a save with no answer says it may not be saved yet, and never that nothing was added', () => {\n    const h = review({ unsure: true });\n    expect(text(h, 'upload-save-unsure')).toBe(cat.saveUnsure);\n    expect(h).not.toContain('upload-save-failed');\n  });\n"
 ],
 [
  "apps/mobile/test/STORY-108.value-lines.test.tsx",
  "failure kind 'unknown' is gone: main says a save with no answer with `unsure` and upload.saveUnsure",
  "  it.each([[undefined, 'saveFailed'], ['limit', 'saveLimit'], ['unknown', 'saveUnknown']] as const)('STORY-108 AC10 AC11 a failure of kind %s says %s', (failure, key) => {\n",
  "  it.each([[undefined, 'saveFailed'], ['limit', 'saveLimit']] as const)('STORY-108 AC10 AC11 a failure of kind %s says %s', (failure, key) => {\n"
 ],
 [
  "apps/mobile/test/STORY-108.value-lines.test.tsx",
  "the replacing assertion for the unknown kind",
  "    expect(by(review({ failed: true, failure }), 'upload-save-failed')!.text).toBe(cat[key]);\n  });\n",
  "    expect(by(review({ failed: true, failure }), 'upload-save-failed')!.text).toBe(cat[key]);\n  });\n  it('STORY-108 AC11 a save with no answer says it may not be saved yet, and never that nothing was added', () => {\n    const h = review({ unsure: true });\n    expect(by(h, 'upload-save-unsure')!.text).toBe(cat.saveUnsure);\n    expect(by(h, 'upload-save-failed')).toBeUndefined();\n  });\n"
 ],
 [
  "apps/web/test/STORY-108.strings.test.ts",
  "upload.saveUnknown is replaced by main's upload.saveUnsure",
  "  'upload.saveUnknown': 'We are not sure the report was saved. Try again, or look for it in Reports.',\n",
  "  'upload.saveUnsure': 'This report may not be saved yet. Stay on this screen, check your internet, then press Save report again.',\n"
 ],
 [
  "apps/mobile/test/STORY-108.save-values.test.ts",
  "complete is asked twice inside one commit (STORY-006), so a lost answer is two lost answers",
  "    const s = server({ loseComplete: 1 });\n    const up = await add(s, fixtureId('fx22'));\n    expect((await up.commit()).ok).toBe(false);\n",
  "    const s = server({ loseComplete: 2 });\n    const up = await add(s, fixtureId('fx22'));\n    expect(await up.commit()).toEqual({ ok: false, code: 'unconfirmed' });\n"
 ],
 [
  "backend/supabase/functions/tests/STORY-108.job-to-database.int.test.ts",
  "the upload job has no uploadState port (main: STORY-006)",
  "      uploadState: (id) => api.uploadState(token, id),\n",
  ""
 ],
 [
  "backend/supabase/functions/tests/STORY-108.save-values.int.test.ts",
  "the upload job has no uploadState port (main: STORY-006)",
  "      uploadState: (id) => api.uploadState(token, id),\n",
  ""
 ],
 [
  "backend/supabase/functions/tests/STORY-108.server-off.int.test.ts",
  "the upload job has no uploadState port (main: STORY-006)",
  "      uploadState: (id) => api.uploadState(token, id),\n",
  ""
 ],
 [
  "backend/supabase/functions/tests/STORY-108.job-to-database.int.test.ts",
  "complete is asked twice inside one commit (STORY-006): a lost answer is two lost answers, and the code is unconfirmed",
  "  let lose = o.loseCompleteAnswer === true;\n",
  "  let lose = o.loseCompleteAnswer === true ? 2 : 0;\n"
 ],
 [
  "backend/supabase/functions/tests/STORY-108.job-to-database.int.test.ts",
  "complete is asked twice inside one commit (STORY-006): a lost answer is two lost answers, and the code is unconfirmed",
  "if (lose) { lose = false; throw new TypeError('offline'); }",
  "if (lose > 0) { lose--; throw new TypeError('offline'); }"
 ],
 [
  "backend/supabase/functions/tests/STORY-108.job-to-database.int.test.ts",
  "complete is asked twice inside one commit (STORY-006): a lost answer is two lost answers, and the code is unconfirmed",
  "    expect(await p.commit()).toEqual({ ok: false, code: 'save_unknown' });\n",
  "    expect(await p.commit()).toEqual({ ok: false, code: 'unconfirmed' });\n"
 ],
 [
  "e2e/web/STORY-108-save-values.spec.ts",
  "complete is asked twice inside one commit (STORY-006): a lost answer is two lost answers, and the code is unconfirmed",
  "  let lose = true;\n  await page.route('**/functions/v1/complete-upload', async (route) => { if (route.request().method() === 'POST' && lose) { lose = false; await route.fetch();",
  "  let lose = 2;\n  await page.route('**/functions/v1/complete-upload', async (route) => { if (route.request().method() === 'POST' && lose > 0) { lose -= 1; await route.fetch();"
 ],
 [
  "e2e/web/STORY-108-save-values.spec.ts",
  "main: a save with no answer shows upload.saveUnsure, never a failure",
  "  await expect(T(page, 'upload-save-failed')).toContainText('We are not sure the report was saved. Try again, or look for it in Reports.');\n",
  "  await expect(T(page, 'upload-save-unsure')).toContainText('This report may not be saved yet. Stay on this screen, check your internet, then press Save report again.');\n  await expect(T(page, 'upload-save-failed')).toHaveCount(0);\n"
 ]
];

const files = new Map();
const problems = [];
for (const [file, why, before, after] of edits) {
  const text = files.get(file) ?? readFileSync(resolve(root, file), 'utf8');
  const found = text.split(before).length - 1;
  if (found !== 1) problems.push(`${file}: expected 1, found ${found} (${why}): ${before.split('\n')[0]}`);
  files.set(file, text.replace(before, () => after));
}
if (problems.length > 0) {
  process.stderr.write(problems.join('\n') + '\nNothing was changed.\n');
  process.exit(1);
}
if (!check) for (const [file, text] of files) writeFileSync(resolve(root, file), text);
process.stdout.write(`${check ? 'check' : 'applied'}: ${edits.length} replacements in ${files.size} files\n`);
