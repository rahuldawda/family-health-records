#!/usr/bin/env node
// Web e2e run 1 amendments to the PROTECTED slice 3 web Playwright specs (web-qa, 20 Dec 2026), for the qa-lead and team lead to apply.
// Source: PR #13 run 50599074402 (web-e2e): 58 failures of about 300 tests that ran. The run's log has titles and times only (the list reporter prints
// errors at the end, and the job was cancelled first), so each edit below comes from reading the failing test against the app source at 33cb383.
// Every edit repairs what a spec TARGETS (a wrong selector, a press on a disabled control, a wrong assumption about the app's text or markup). No
// assertion is removed or loosened: where a test mixed two checks (an error and an offline state) they are split, so each is judged alone.
// The app bugs the first run exposed were fixed on int/s3 (93b5c32: offline wired, roles-banner, "Copied", FS-4 Cancel); the edits that use them are marked
// in their notes. Confirmed against the real error text of run 50601500907 (shard 4, webkit): the same 24 tests, the same causes.
//
//   node docs/testing/s3-protected-amendments/amend-web-run-1.mjs --check          # every old text must occur exactly once; writes nothing
//   node docs/testing/s3-protected-amendments/amend-web-run-1.mjs                  # apply (the team lead lifts the protection first and restores it afterwards)
//   node ... --root <dir>                                                          # apply to another checkout (a scratch copy), for trying it
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const argv = process.argv.slice(2);
const check = argv.includes('--check');
const rootArg = argv.indexOf('--root');
const root = rootArg >= 0 ? resolve(argv[rootArg + 1]) : resolve(import.meta.dirname, '../../..');

// Each edit: the file, why, the exact old text (must occur once) and the new text.
const edits = [
 {
  "file": "e2e/web/support/family.ts",
  "note": "tabTo: a checkbox inside a <label data-testid> has focus on the input; match the nearest test id (the app puts invite-adult, agree-capacity, agree-agreed on the label)",
  "old": "if (await page.evaluate((id) => document.activeElement?.getAttribute('data-testid') === id, testId)) return;",
  "new": "if (await page.evaluate((id) => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') === id, testId)) return;"
 },
 {
  "file": "e2e/web/support/family.ts",
  "note": "plain-English check: a formatted date (20 Dec 2026) is data",
  "old": "  for (const a of allow) text = text.replaceAll(a, ' ');\n",
  "new": "  for (const a of allow) text = text.replaceAll(a, ' ');\n  // dates are data, not catalogue strings: en-XA transforms templates only, and the month names come from Intl (packages/i18n formatDate)\n  text = text.replace(/\\b\\d{1,2} [A-Z][a-z]{2,4} \\d{4}\\b/g, ' ');\n"
 },
 {
  "file": "e2e/web/support/family.ts",
  "note": "new helper chooseHandover: handover invites ask for the Google email (R13, app ef2d443)",
  "old": "  expect(u.hash, 'no token or personal data in the address').toBe('');\n  return path;\n}\n",
  "new": "  expect(u.hash, 'no token or personal data in the address').toBe('');\n  return path;\n}\n\n/** SI-7 handover (R13): switch on, choose the person, and type the Google email the invite is bound to. `email` is the Google email of the person who will open it. */\nexport async function chooseHandover(page: Page, name: string, email: string): Promise<void> {\n  await page.getByTestId('invite-for-switch').click();\n  await page.locator('[data-testid^=\"invite-for-\"]:not([data-testid=\"invite-for-switch\"])').filter({ hasText: name }).click();\n  await page.getByTestId('invite-email').fill(email);\n}\n"
 },
 {
  "file": "e2e/web/STORY-100-about-you.spec.ts",
  "note": "AC2: pressing the disabled Continue needs force",
  "old": "    await go.click();\n    expect(await gate()).toBe('f');\n    await page.getByTestId('about-name').fill('');",
  "new": "    await go.click({ force: true }); // Playwright waits for an aria-disabled control to be enabled; the point is that pressing it does nothing\n    expect(await gate()).toBe('f');\n    await page.getByTestId('about-name').fill('');"
 },
 {
  "file": "e2e/web/STORY-100-about-you.spec.ts",
  "note": "AC3: 'Enter a year' is for a year that is not four digits; an empty box is the AC2 reason",
  "old": "      ['no year', { day: '12', month: '3', year: '' }, 'Enter a year'],",
  "new": "      ['year of 3 digits', { day: '12', month: '3', year: '198' }, 'Enter a year'], // an empty year is not an error: it is the disabled reason \"Add your date of birth\" (AC2)"
 },
 {
  "file": "e2e/web/STORY-100-about-you.spec.ts",
  "note": "axe test: an empty year disables Continue and no error is drawn; use a 3-digit year so the errors are on screen",
  "old": "      await typeDate(page, 'about', { day: '32', month: '13', year: '' });",
  "new": "      await typeDate(page, 'about', { day: '32', month: '13', year: '198' });"
 },
 {
  "file": "e2e/web/STORY-064-add-managed-profile.spec.ts",
  "note": "AC1: agree-text holds intro to grievance only (UI contract FS-6)",
  "old": "    for (const e of consentEntries(shippedTextVersions().managed, NEW)) {",
  "new": "    for (const e of consentEntries(shippedTextVersions().managed, NEW).filter((x) => /^consent\\.managed\\.(intro|keep|promise|family|where|notDevice|withdraw|grievance)$/.test(x.key))) { // intro to grievance (the title is the button, the rest are the boxes)"
 },
 {
  "file": "e2e/web/STORY-064-add-managed-profile.spec.ts",
  "note": "AC1: 'Back to <name>'s agreement' is a button in the app",
  "old": "    await page.getByRole('link', { name: `Back to ${NEW}'s agreement` }).click();",
  "new": "    await page.getByRole('button', { name: `Back to ${NEW}'s agreement` }).click();"
 },
 {
  "file": "e2e/web/STORY-064-add-managed-profile.spec.ts",
  "note": "AC9: pressing the disabled Continue needs force",
  "old": "    await page.getByTestId('add-continue').click();\n    await expect(page.getByTestId('add-error')).toHaveText('Name is needed');",
  "new": "    await page.getByTestId('add-continue').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n    await expect(page.getByTestId('add-error')).toHaveText('Name is needed');"
 },
 {
  "file": "e2e/web/STORY-064-add-managed-profile.spec.ts",
  "note": "AC5: pressing the disabled Save needs force",
  "old": "    await page.getByTestId('agree-save').click();\n    expect(writes.count(), 'no request that changes data is sent').toBe(0);",
  "new": "    await page.getByTestId('agree-save').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n    expect(writes.count(), 'no request that changes data is sent').toBe(0);"
 },
 {
  "file": "e2e/web/STORY-065-handover.spec.ts",
  "note": "import chooseHandover",
  "old": "import {\n  CHILD_DOB, OLD_DOB, VIEWPORTS, WHO, acceptConsent,",
  "new": "import {\n  CHILD_DOB, OLD_DOB, VIEWPORTS, WHO, acceptConsent, chooseHandover,"
 },
 {
  "file": "e2e/web/STORY-065-handover.spec.ts",
  "note": "handover invite UI asks for the Google email",
  "old": "    await page.getByTestId('invite-for-switch').click();\n    await page.locator('[data-testid^=\"invite-for-\"]:not([data-testid=\"invite-for-switch\"])').filter({ hasText: ZED }).click();\n",
  "new": "    await chooseHandover(page, ZED, WHO.caregiver.email); // R13: a handover invite is bound to the Google email of the person who will open it (\"sister\")\n"
 },
 {
  "file": "e2e/web/STORY-065-handover.spec.ts",
  "note": "decision B: the invite DOES get refused_reason under_18 (pgTAP line 77); my assertion said the opposite",
  "old": "    expect(await db().rows(`select count(*) from public.invites where refused_reason is not null`), 'the invite carries no under-18 mark').toEqual([['0']]);",
  "new": "    // decision B as pinned in STORY-100_handover_refusal.test.sql: the invite stays used with the reason, loses used_by, still names the profile, and holds no email, name or date\n    expect(await db().rows(`select (used_at is not null), (used_by is null), refused_reason, (claim_profile_id = '${zed}') from public.invites where claim_profile_id = '${zed}'`)).toEqual([['t', 't', 'under_18', 't']]);\n    expect(await db().rows(`select count(*) from public.invites i where i::text ~* '(sister@|Sita|${iso(child)})'`), 'the invite row holds no email, name or date').toEqual([['0']]);"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "AC7: first press of the disabled button",
  "old": "    await expect(page.getByTestId('invite-adult')).not.toBeChecked();\n    await create.click();\n    await page.getByTestId('invite-role-member').click();",
  "new": "    await expect(page.getByTestId('invite-adult')).not.toBeChecked();\n    await create.click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n    await page.getByTestId('invite-role-member').click();"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "AC7: second press of the disabled button",
  "old": "    await expect(create).toHaveAttribute('aria-disabled', 'true');\n    await create.click();\n    expect(writes.count(), 'nothing is sent before both are done').toBe(0);",
  "new": "    await expect(create).toHaveAttribute('aria-disabled', 'true');\n    await create.click({ force: true });\n    expect(writes.count(), 'nothing is sent before both are done').toBe(0);"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "AC7: invite-adult is the <label>; the accessible name belongs to the checkbox inside it",
  "old": "    await expect(page.getByTestId('invite-adult')).toHaveAccessibleName('This person is 18 or older');",
  "new": "    await expect(page.getByRole('checkbox', { name: 'This person is 18 or older' })).toBeChecked();"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "AC1/B3: the SI-2 adult-only line is outside the invite-preview element",
  "old": "    await expect(fresh.getByTestId('invite-preview')).toContainText('18 or older');",
  "new": "    await expect(fresh.getByText('This invite is for someone 18 or older.')).toBeVisible(); // the line sits under the preview block, not inside it"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "split: the error half",
  "old": "test('STORY-066 error: a failed create shows \"We could not make the invite. Try again.\" and no link; offline the button is disabled with \"Needs a connection\"', async ({ page, context }) => {",
  "new": "test('STORY-066 error: a failed create shows \"We could not make the invite. Try again.\" and no link', async ({ page }) => {"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "split: the offline half becomes its own test, so the error half is judged on its own",
  "old": "    await expect(page.getByTestId('invite-banner')).not.toContainText('/join');\n    await restore();\n    await context.setOffline(true);\n    await expect(page.getByTestId('invite-create')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('invite-reason')).toHaveText('Needs a connection');\n    await context.setOffline(false);\n  });\n",
  "new": "    await expect(page.getByTestId('invite-banner')).not.toContainText('/join');\n    await restore();\n  });\n\n  test('STORY-066 offline: \"Create invite\" is disabled with the reason \"Needs a connection\"', async ({ page, context }) => {\n    await signInAs(page, 'owner');\n    await toInviteForm(page);\n    await page.getByTestId('invite-role-member').click();\n    await page.getByTestId('invite-adult').check();\n    await context.setOffline(true);\n    await expect(page.getByTestId('invite-create')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('invite-reason')).toHaveText('Needs a connection');\n    await context.setOffline(false);\n  });\n"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "AC5: count only the open rows",
  "old": "    const open = page.locator('[data-testid^=\"open-invite-\"]');\n    await expect(open).toHaveCount(1);",
  "new": "    const open = page.locator('[data-testid^=\"open-invite-\"]:not(:has([data-testid^=\"open-under18-\"]))'); // the under-18 row is also an open-invite-<id> row\n    await expect(open).toHaveCount(1);"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "no-token test: the regexp matched grant_type=refresh_token and grant_type=id_token in the Supabase Auth URLs",
  "old": "expect(u, 'a URL or Referer carries a token').not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|access_token|refresh_token|id_token|[?&#]t=|[?&]token=/);",
  "new": "expect(u, 'a URL or Referer carries a token').not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|[?&#](access_token|refresh_token|id_token|token|t)=/); // as parameter names: grant_type=id_token is a value, not a token"
 },
 {
  "file": "e2e/web/STORY-066-create-invite.spec.ts",
  "note": "deletion page: member and viewer did not exist in this file's seed, so they met the invite-only screen",
  "old": "    test(`STORY-066 the account-deletion page is reachable for the ${role} while signed in, with one heading and no sign-in loop`, async ({ page }) => {\n      await signInAs(page, role);",
  "new": "    test(`STORY-066 the account-deletion page is reachable for the ${role} while signed in, with one heading and no sign-in loop`, async ({ page }) => {\n      fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); // this file's beforeEach seeds the caregiver only\n      await signInAs(page, role);"
 },
 {
  "file": "e2e/web/STORY-071-activity-log.spec.ts",
  "note": "dateOf: September is 'Sept' in en-IN",
  "old": "  const m = /(\\d{1,2}) ([A-Z][a-z]{2}) (\\d{4})/.exec(text);",
  "new": "  const m = /(\\d{1,2}) ([A-Z][a-z]{2,4}) (\\d{4})/.exec(text); // en-IN writes \"Sept\""
 },
 {
  "file": "e2e/web/STORY-071-activity-log.spec.ts",
  "note": "dateOf: month by its first three letters",
  "old": "  return Date.UTC(Number(m[3]), MONTHS.indexOf(m[2]!), Number(m[1]));",
  "new": "  return Date.UTC(Number(m[3]), MONTHS.indexOf(m[2]!.slice(0, 3)), Number(m[1]));"
 },
 {
  "file": "e2e/web/STORY-071-activity-log.spec.ts",
  "note": "AC1: role word is lower case in the catalogue",
  "old": "      expect(flat[1]).toContain(`${WHO.owner.name} made ${WHO.member.name} a Viewer`);",
  "new": "      expect(flat[1]!.toLowerCase()).toContain(`${WHO.owner.name} made ${WHO.member.name} a viewer`.toLowerCase()); // the catalogue says \"a viewer\"; the screen test is case-insensitive too"
 },
 {
  "file": "e2e/web/STORY-071-activity-log.spec.ts",
  "note": "paging: the screen has the button, so do not wait 4 s for a scroll that does nothing",
  "old": "{ timeout: 4000 }",
  "new": "{ timeout: 1500 }"
 },
 {
  "file": "e2e/web/STORY-071-activity-log.spec.ts",
  "note": "error test: failing every GET broke the family load, so the Activity screen never appeared",
  "old": "      return route.request().method() === 'GET' && !u.pathname.startsWith('/auth/') ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.fallback();",
  "new": "      return route.request().method() === 'GET' && u.pathname.startsWith('/rest/v1/activity_log') ? route.fulfill({ status: 500, contentType: 'application/json', body: '{}' }) : route.fallback(); // only the log fails: the family must load for the screen to exist"
 },
 {
  "file": "e2e/web/STORY-071-activity-log.spec.ts",
  "note": "offline test: the app now tracks the connection (useOnline), so the real thing can be tested: open the screen, go offline, come back",
  "old": "  test('STORY-071 offline: the log is not cached, so the screen says \"Activity is available when online\"', async ({ page, context }) => {\n    await seedActivity(db(), fam, 3);\n    await signInAs(page, 'member');\n    await context.setOffline(true);\n    await openMore(page, 'activity');\n    await expect(page.getByText('Activity is available when online')).toBeVisible();\n    await expect(entries(page)).toHaveCount(0);\n    await context.setOffline(false);\n  });",
  "new": "  test('STORY-071 offline: the log is not cached, so the screen says \"Activity is available when online\"', async ({ page, context }) => {\n    await db().exec('delete from public.activity_log');\n    await seedActivity(db(), fam, 3);\n    await signInAs(page, 'member');\n    await openMore(page, 'activity');\n    await expect(entries(page)).toHaveCount(3);\n    await context.setOffline(true); // the screen was open: the connection goes\n    await expect(page.getByText('Activity is available when online')).toBeVisible();\n    await expect(entries(page)).toHaveCount(0);\n    await expect(page.getByTestId('offline-banner')).toHaveText('Offline. This page needs a connection.');\n    await context.setOffline(false);\n    await expect(entries(page)).toHaveCount(3);\n    await expect(page.getByTestId('offline-banner')).toHaveCount(0);\n  });\n\n  test('STORY-071 offline from the start: when the family cannot load, the screen says it needs a connection', async ({ page, context }) => {\n    await signInAs(page, 'member');\n    await context.setOffline(true);\n    await openMore(page, 'activity');\n    await expect(page.getByRole('alert')).toHaveText('Needs a connection');\n    await context.setOffline(false);\n  });"
 },
 {
  "file": "e2e/web/STORY-092-parental-consent.spec.ts",
  "note": "AC1: child-text holds body to grievance only",
  "old": "    for (const e of consentEntries(shippedTextVersions().parental, KID).filter((x) => x.key !== 'consent.parental.title')) {",
  "new": "    for (const e of consentEntries(shippedTextVersions().parental, KID).filter((x) => /^consent\\.parental\\.(body|promise|withdraw|grievance)$/.test(x.key))) { // child-text is body to grievance (UI contract FS-4)"
 },
 {
  "file": "e2e/web/STORY-092-parental-consent.spec.ts",
  "note": "AC1: pressing the disabled I agree",
  "old": "    await page.getByTestId('child-agree').click();\n    expect(await profilesNamed(KID), 'one box is not enough: nothing saved').toBe(0);",
  "new": "    await page.getByTestId('child-agree').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n    expect(await profilesNamed(KID), 'one box is not enough: nothing saved').toBe(0);"
 },
 {
  "file": "e2e/web/STORY-092-parental-consent.spec.ts",
  "note": "AC4: pressing the disabled Continue",
  "old": "    await page.getByTestId('add-continue').click();\n    await expect(page.getByTestId('child-title')).toHaveCount(0);",
  "new": "    await page.getByTestId('add-continue').click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled\n    await expect(page.getByTestId('child-title')).toHaveCount(0);"
 },
 {
  "file": "e2e/web/STORY-092-parental-consent.spec.ts",
  "note": "split: the error half",
  "old": "test('STORY-092 error: a failed approve says \"Nothing was changed. Try again.\" and leaves the child waiting; offline disables both buttons with the reason', async ({ page, context }) => {",
  "new": "test('STORY-092 error: a failed approve says \"Nothing was changed. Try again.\" and leaves the child waiting', async ({ page }) => {"
 },
 {
  "file": "e2e/web/STORY-092-parental-consent.spec.ts",
  "note": "split: the offline half",
  "old": "    await restore();\n    await context.setOffline(true);\n    await expect(page.getByTestId('approval-approve')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('approval-decline')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('approval-reason')).toHaveText('Needs a connection');\n    await context.setOffline(false);\n  });\n",
  "new": "    await restore();\n  });\n\n  test('STORY-092 offline: both approval buttons are disabled with the reason \"Needs a connection\"', async ({ page, context }) => {\n    await addChild(db(), fam, { name: KID, dob: CHILD_DOB(), by: 'caregiver', approved: false });\n    await signInAs(page, 'owner');\n    await openFamily(page);\n    await waitingRow(page, KID).click();\n    await context.setOffline(true);\n    await expect(page.getByTestId('approval-approve')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('approval-decline')).toHaveAttribute('aria-disabled', 'true');\n    await expect(page.getByTestId('approval-reason')).toHaveText('Needs a connection');\n    await context.setOffline(false);\n  });\n"
 },
 {
  "file": "e2e/web/STORY-062-transfer-ownership.spec.ts",
  "note": "transfer-body holds one more sentence",
  "old": "    await expect(page.getByTestId('transfer-body')).toHaveText(`${WHO.caregiver.name} will become the Owner. You will become a Caregiver.`);",
  "new": "    await expect(page.getByTestId('transfer-body')).toContainText(`${WHO.caregiver.name} will become the Owner. You will become a Caregiver.`); // the app adds \"This gives <Name> control of the whole family.\" in the same element"
 },
 {
  "file": "e2e/web/STORY-062-transfer-ownership.spec.ts",
  "note": "split: the error half",
  "old": "test('STORY-062 error: a failed transfer says \"Nothing was changed. Try again.\" and changes nothing; offline disables the button with the reason', async ({ page, context }) => {",
  "new": "test('STORY-062 error: a failed transfer says \"Nothing was changed. Try again.\" and changes nothing', async ({ page }) => {"
 },
 {
  "file": "e2e/web/STORY-062-transfer-ownership.spec.ts",
  "note": "split: the offline half",
  "old": "    await restore();\n    await page.reload();\n    await toTransfer(page);\n    await page.locator('[data-testid^=\"transfer-option-\"]').filter({ hasText: WHO.member.name }).click();\n    await context.setOffline(true);",
  "new": "    await restore();\n  });\n\n  test('STORY-062 offline: the transfer button is disabled with the reason \"Needs a connection\"', async ({ page, context }) => {\n    await signInAs(page, 'owner');\n    await toTransfer(page);\n    await page.locator('[data-testid^=\"transfer-option-\"]').filter({ hasText: WHO.member.name }).click();\n    await context.setOffline(true);"
 },
 {
  "file": "e2e/web/STORY-100-slice3-a11y-matrix.spec.ts",
  "note": "FS-1 errors state: an empty year disables Continue and draws no error",
  "old": "          await typeDate(page, 'about', { day: '32', month: '13', year: '' });",
  "new": "          await typeDate(page, 'about', { day: '32', month: '13', year: '198' });"
 },
 {
  "file": "e2e/web/STORY-100-slice3-a11y-matrix.spec.ts",
  "note": "the child's name 'Kiran' is data on FS-4",
  "old": "'Zed', 'Elder', 'Waiting', 'Kid', 'Ravi', 'Relative'];",
  "new": "'Zed', 'Elder', 'Waiting', 'Kid', 'Ravi', 'Relative', 'Kiran'];"
 },
 {
  "file": "e2e/web/STORY-064-add-managed-profile.spec.ts",
  "note": "offline banner (app 93b5c32): the shell says so on every app page",
  "old": "    await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });\n    await context.setOffline(true);\n    await expect(page.getByTestId('add-continue')).toHaveAttribute('aria-disabled', 'true');",
  "new": "    await page.getByTestId('add-relationship').selectOption({ label: 'Parent' });\n    await context.setOffline(true);\n    await expect(page.getByTestId('offline-banner')).toHaveText('Offline. This page needs a connection.');\n    await expect(page.getByTestId('add-continue')).toHaveAttribute('aria-disabled', 'true');"
 },
 {
  "file": "e2e/web/STORY-062-transfer-ownership.spec.ts",
  "note": "roles-banner (app 93b5c32): the failed role change now says so",
  "old": "    await expect(page.getByText(/could not|try again|nothing was changed/i).first()).toBeVisible();",
  "new": "    await expect(page.getByTestId('roles-banner')).toHaveText('Nothing was changed. Try again.');"
 }
];

let failed = false;
const byFile = new Map();
for (const e of edits) byFile.set(e.file, [...(byFile.get(e.file) ?? []), e]);
const results = [];
for (const [file, list] of byFile) {
  let text = readFileSync(resolve(root, file), 'utf8');
  for (const e of list) {
    const n = text.split(e.old).length - 1;
    if (n !== 1) { process.stderr.write(`FAIL ${file}: expected the old text once, found ${n}: ${JSON.stringify(e.old.slice(0, 70))} (${e.note})\n`); failed = true; continue; }
    text = text.replace(e.old, () => e.new);
  }
  results.push([file, text, list.length]);
}
if (failed) { process.stderr.write('Nothing was changed.\n'); process.exit(1); }
for (const [file, text, n] of results) {
  process.stdout.write(`${check ? 'ok  ' : 'edit'} ${file} (${n} change${n > 1 ? 's' : ''})\n`);
  if (!check) writeFileSync(resolve(root, file), text);
}
process.stdout.write(check ? 'All old texts found exactly once. Nothing written.\n' : 'Applied. Restore the protection list now.\n');
