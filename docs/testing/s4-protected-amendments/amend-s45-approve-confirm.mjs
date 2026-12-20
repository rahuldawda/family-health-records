#!/usr/bin/env node
// Slice 4 amendment to a PROTECTED e2e test (STORY-068 AC1 AC3, S4-5), prepared by the qa-lead for the team lead's fast path.
// Approving a leave request moves the person's page out of the family for good, so the design (FS-8, both platforms) and the destructive-action rule put a confirm step on
// Approve: the inline `leave-approve-<id>` button opens a dialog with `leave-approve-cancel` first and `leave-approve-yes`, "Approve and move? This cannot be undone."
// Changes (no assertion is changed, removed or weakened):
//   1. in the approval test, `leave-approve-yes` is clicked after the first click (a test step);
//   2. one new web test: Cancel in that dialog leaves the request pending (the row stays, `leavers()` is still pending).
// e2e/mobile/STORY-068-leave-group.yaml never approves (it has no approve step), so nothing changes there.
//
//   node docs/testing/s4-protected-amendments/amend-s45-approve-confirm.mjs --check   # verify the old text is found exactly once; writes nothing
//   node docs/testing/s4-protected-amendments/amend-s45-approve-confirm.mjs           # apply (the team lead lifts the protection first and restores it afterwards)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const file = 'e2e/web/STORY-068-leave-group.spec.ts';

const approveClick = "    await page.getByTestId(`leave-approve-${id}`).click();\n    await expect(page.getByTestId(`leave-request-${id}`)).toHaveCount(0);\n";
const cancelTest = `  test('STORY-068 AC3 Cancel in the "Approve and move?" dialog changes nothing: the request stays pending and the person is still in the family', async ({ page, browser, baseURL }) => {
    const member = await newSessionAs(browser, baseURL, 'member');
    await openFamily(member);
    await member.getByTestId('family-leave').click();
    await member.getByTestId('leave-confirm').click();
    await expect(member.getByTestId('leave-pending')).toBeVisible();
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-requests').click();
    const [[id]] = (await db().rows(\`select id from public.leave_requests\`)) as [[string]];
    await page.getByTestId(\`leave-approve-\${id}\`).click();
    await expect(page.getByText('Approve and move? This cannot be undone.')).toBeVisible();
    await page.getByTestId('leave-approve-cancel').click();
    await expect(page.getByTestId(\`leave-request-\${id}\`)).toBeVisible();
    expect(await leavers()).toEqual([['pending']]);
    await member.context().close();
  });

`;
const edits = [
  {
    old: approveClick,
    new: "    await page.getByTestId(`leave-approve-${id}`).click();\n    await page.getByTestId('leave-approve-yes').click();\n    await expect(page.getByTestId(`leave-request-${id}`)).toHaveCount(0);\n",
  },
  {
    old: "  test('STORY-068 AC7 a declined request changes nothing",
    new: cancelTest + "  test('STORY-068 AC7 a declined request changes nothing",
  },
];

let text = readFileSync(resolve(root, file), 'utf8');
for (const e of edits) {
  const n = text.split(e.old).length - 1;
  if (n !== 1) { process.stderr.write(`${file}: expected the old text exactly once, found ${n}: ${e.old.slice(0, 70)}\n`); process.exit(1); }
  text = text.replace(e.old, () => e.new);
}
if (check) { process.stdout.write('ok: every old text is found exactly once (1 file)\n'); process.exit(0); }
writeFileSync(resolve(root, file), text);
process.stdout.write(`amended ${file}\n`);
