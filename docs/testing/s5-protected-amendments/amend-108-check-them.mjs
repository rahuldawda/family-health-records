#!/usr/bin/env node
// qa-lead amendment for STORY-108 AC14 (S5-A12). Not applied by its author.
//   node docs/testing/s5-protected-amendments/amend-108-check-them.mjs --check   # report only
//   node docs/testing/s5-protected-amendments/amend-108-check-them.mjs           # apply (team lead), with the build of the button
//
// AC14 held "Check them" back only until S5-A11 was merged. It is now. UP-9 shows an outlined "Check them" before "Done" when values wait and the
// person may check them (docs/design/mobile/upload-and-share.md, UP-9), and it opens Values to check for the person the report was saved for.
// What the build has to offer: <UploadSaved onCheck?: () => void>, passed by the host only when the person may check; the button has the test id
// "upload-check-values". The old "not there" assertions stay where they are: they render without onCheck, which is "may not check".
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const check = process.argv.includes('--check');
const root = fileURLToPath(new URL('../../../', import.meta.url));

const webUnit = `
describe('STORY-108 AC14 UP-9 "Check them" on the web', () => {
  const offered = (values: Record<string, unknown> = {}) => render(<UploadSaved result={R(values) as never} personName="Asha Synthetic" onDone={noop} onCheck={noop} />);
  const button = (h: string, id: string) => new RegExp(\`<button[^>]*data-testid="\${id}"[^>]*>\`).exec(h)?.[0] ?? '';
  it.each([{}, { dated: false }, { undrawable: true }])('STORY-108 AC14 values wait and the person may check them (%o): an outlined "Check them" before "Done", which stays the main button', (values) => {
    const h = offered(values);
    expect(text(h, 'upload-check-values')).toBe('Check them');
    expect(button(h, 'upload-check-values')).toContain('btn-outlined');
    expect(button(h, 'upload-done')).toContain('btn-primary');
    expect(h.indexOf('upload-check-values')).toBeLessThan(h.indexOf('upload-done'));
  });
  it('STORY-108 AC14 a person who may not check gets no button, and the waiting line stays', () => {
    const h = saved();
    expect(h).not.toContain('upload-check-values');
    expect(text(h, 'upload-values-waiting')).toBeDefined();
  });
  it.each([{ toCheck: 0 }, { state: 'none', count: 0, toCheck: 0 }, { state: 'unreadable', count: 0, toCheck: 0 }, { state: 'not_saved', count: 0, toCheck: 0 }, { state: 'not_read', count: 0, toCheck: 0 }])(
    'STORY-108 AC14 nothing waits (%o): no button, also for a person who may check', (values) => {
      const h = offered(values);
      expect(h).toContain('upload-done');
      expect(h).not.toContain('upload-check-values');
    });
});
`;

const mobileUnit = `
describe('STORY-108 AC14 UP-9 "Check them" on Android', () => {
  const offered = (values: Record<string, unknown> = {}, look?: 'standard' | 'calm') => render(<UploadSaved result={R(values) as never} personName="Asha Synthetic" look={look} onDone={noop} onCheck={noop} />);
  it.each(['standard', 'calm'] as const)('STORY-108 AC14 %s: values wait and the person may check them: an outlined "Check them" before "Done", which stays the main button', (look) => {
    for (const values of [{}, { dated: false }, { undrawable: true }]) {
      const h = offered(values, look);
      const button = by(h, 'upload-check-values')!;
      expect(button.text).toBe('Check them');
      expect(button.props.style.backgroundColor).toBe('transparent');
      expect(button.props.style.borderColor).not.toBe('transparent');
      expect(by(h, 'upload-done')!.props.style.backgroundColor).not.toBe('transparent');
      expect(button.at).toBeLessThan(by(h, 'upload-done')!.at);
    }
  });
  it('STORY-108 AC14 a person who may not check gets no button, and the waiting line stays', () => {
    const h = saved();
    expect(by(h, 'upload-check-values')).toBeUndefined();
    expect(by(h, 'upload-values-waiting')).toBeDefined();
  });
  it.each([{ toCheck: 0 }, { state: 'none', count: 0, toCheck: 0 }, { state: 'unreadable', count: 0, toCheck: 0 }, { state: 'not_saved', count: 0, toCheck: 0 }, { state: 'not_read', count: 0, toCheck: 0 }])(
    'STORY-108 AC14 nothing waits (%o): no button, also for a person who may check', (values) => {
      const h = offered(values);
      expect(by(h, 'upload-done')).toBeDefined();
      expect(by(h, 'upload-check-values')).toBeUndefined();
    });
});
`;

const webE2e = `
test('STORY-108 AC-14 web: with values waiting, "Check them" on Saved opens Values to check for the person the report was saved for', async ({ page }) => {
  const member = fam.members.member!;
  await signInAs(page, 'owner');
  expect(await startUpload(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }], { date: '12 Mar 2026' })), member.profileId)).toBe('review');
  await save(page);
  expect((await stored()).filter((r) => r.status === 'pending' && r.profileId === member.profileId).length).toBeGreaterThan(0);
  await expect(T(page, 'upload-done')).toBeVisible();
  await expect(T(page, 'upload-check-values')).toHaveText('Check them');
  await T(page, 'upload-check-values').click();
  await expect(T(page, 'review-title')).toBeVisible();
  await expect(T(page, 'review-person')).toContainText(member.name);
  await expect(T(page, 'review-start')).toBeVisible();
});

test('STORY-108 AC-14 web: a member is offered "Check them" for their own report', async ({ page }) => {
  await signInAs(page, 'member');
  expect(await startUpload(page, tempFile('synthetic.pdf', valuesPdf([{ rows: CBC }], { date: '12 Mar 2026' })), fam.members.member!.profileId)).toBe('review');
  await save(page);
  await T(page, 'upload-check-values').click();
  await expect(T(page, 'review-title')).toBeVisible();
  await expect(T(page, 'review-start')).toBeVisible();
});
`;

const scrollTo = (id) => `- runFlow:\n    file: subflows/scroll-to.yaml\n    env:\n      ID: ${id}\n`;
const MAESTRO_OLD = `- assertNotVisible:\n    id: upload-check-values\n${scrollTo('upload-done')}- tapOn:\n    id: upload-done\n`;
const MAESTRO_NEW = `# STORY-108 AC14: values wait, so "Check them" is offered above "Done"; it opens Values to check, and Back from there is Home
${scrollTo('upload-done')}- assertVisible:\n    id: upload-done
${scrollTo('upload-check-values')}- assertVisible:\n    id: upload-check-values\n    text: "Check them"
- tapOn:\n    id: upload-check-values
- extendedWaitUntil:\n    visible:\n      id: review-title\n    timeout: 20000
- back
`;

/** [file, old, new] each old exactly once; an old of null appends new at the end of the file */
const edits = [
  ['apps/web/test/STORY-108.saved-screen-values.test.tsx', null, webUnit],
  ['apps/mobile/test/STORY-108.value-lines.test.tsx', null, mobileUnit],
  ['e2e/web/STORY-108-save-values.spec.ts', null, webE2e],
  ['e2e/mobile/STORY-108-save-values.yaml', MAESTRO_OLD, MAESTRO_NEW],
];

const files = new Map();
const problems = [];
for (const [file, from, to] of edits) {
  const text = files.get(file) ?? readFileSync(root + file, 'utf8');
  if (from === null) {
    if (text.includes('"Check them"')) problems.push(`${file}: already has "Check them" tests`);
    else files.set(file, text + to);
  } else {
    const found = text.split(from).length - 1;
    if (found !== 1) problems.push(`${file}: expected 1, found ${found}: ${JSON.stringify(from.slice(0, 80))}`);
    else files.set(file, text.split(from).join(to));
  }
}
if (problems.length) {
  process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`);
  process.exit(1);
}
if (check) process.stdout.write(`check ok: ${edits.length} edits in ${files.size} files would apply\n`);
else {
  for (const [file, text] of files) writeFileSync(root + file, text);
  process.stdout.write(`applied: ${edits.length} edits in ${files.size} files\n`);
}
