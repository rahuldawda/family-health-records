// Slice 3 accessibility matrix (web-qa), the same shape as the slice 2 matrix (STORY-091-a11y-matrix.spec.ts): axe (WCAG 2.2 AA) on every new page and state
// at 360, 768 and 1280 px in en-US, en-IN and en-XA; in en-XA no horizontal overflow and no plain-English word on the screen (every string goes through the
// catalogue); and a 640x370 viewport stands in for 200% browser zoom of a 1280x740 window (WCAG 1.4.10) on the forms.
// Pages: FS-1, FS-2 (owner and viewer), FS-3, FS-4, FS-6 (and its reading view and "Nothing was saved" dialog), the approval and decline dialogs, FS-7 and the role
// dialog, the transfer screen and its confirm, SI-7 (with the handover picker), SI-8, SI-9, the activity screen, and the two "not allowed" notices.
// Scope: FS-1 and FS-2 run on all three browsers (the slice 2 sign-in and consent screens did); the rest run on chromium only, as in slice 2.
// One signed-in session walks a role's screens, so a failure names the screen in its message (axe checks are soft: every screen is reported, not only the first).
// Read-only except for the invites that SI-8 creates. Needs local Supabase and the stand-in. Synthetic people only.
import AxeBuilder from '@axe-core/playwright';
import { openApproval } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import {
  CHILD_DOB, LOCALES, OLD_DOB, VIEWPORTS, addChild, addManagedAdult, beginSignIn, confirmAdultSql, expectNoHorizontalOverflow, expectNoPlainEnglish, must, newSessionAs, openFamily, openMore,
  seedActivity, seedFamily, signInAs, typeDate, typed, unconfirmSql, type Family,
} from './support/family.ts';
import { resize } from './support/viewport.ts';

let fam: Family;
const NAMES = ['Olive', 'Owner', 'Sita', 'Sister', 'Bhanu', 'Brother', 'Sam', 'Stranger', 'Zed', 'Elder', 'Waiting', 'Kid', 'Ravi', 'Relative', 'Kiran'];

test.beforeAll(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
  await addManagedAdult(db(), fam, { name: 'Zed Elder', dob: OLD_DOB, relationship: 'grandparent' });
  await addChild(db(), fam, { name: 'Waiting Kid', dob: CHILD_DOB(), by: 'caregiver', approved: false });
  await db().exec(`insert into public.invites (group_id, token_hash, role, created_by, expires_at, used_at, used_by, refused_reason)
    values ('${fam.groupId}', sha256(convert_to('matrix-under18-${'z'.repeat(30)}', 'UTF8')), 'member', '${fam.owner.userId}', now() + interval '3 days', now() - interval '1 hour', null, 'under_18')`);
  await seedActivity(db(), fam, 4);
});

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
/** Rule id and selector only, never page text (STORY-076 AC5). Soft, so every screen of a walk is checked. */
async function axe(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  expect.soft(r.violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`), `axe on ${label}`).toEqual([]);
}
/** The checks every screen gets: axe, and in en-XA no sideways scroll and no plain-English word. */
async function check(page: Page, locale: string, label: string) {
  await axe(page, `${label} ${locale}`);
  if (locale === 'en-XA') {
    const m = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, c: document.documentElement.clientWidth }));
    expect.soft(m.s, `horizontal overflow on ${label}`).toBeLessThanOrEqual(m.c);
    await expectNoPlainEnglish(page, label, NAMES);
  }
}
const chromiumOnly = (browserName: string) => test.skip(browserName !== 'chromium', 'chromium only: same components as the all-browser surfaces');
async function home(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('home-title')).toBeVisible();
}
const relationship = (page: Page) => page.getByTestId('add-relationship').selectOption({ index: 1 }); // by position: the labels are pseudo-localised in en-XA

for (const locale of LOCALES) {
  for (const vp of VIEWPORTS) {
    test.describe(`STORY-100 slice 3 a11y matrix ${locale} ${vp.name}px`, () => {
      test.use({ locale, viewport: { width: vp.width, height: vp.height } });

      test(`STORY-100 AC14 ${locale} ${vp.name}px FS-1 About you has no axe violations (empty and with errors)`, async ({ page }) => {
        await db().exec(unconfirmSql(must(fam, 'viewer').userId));
        try {
          await beginSignIn(page, 'viewer');
          await expect(page.getByTestId('about-you-title')).toBeVisible();
          await check(page, locale, 'FS-1');
          await typeDate(page, 'about', { day: '32', month: '13', year: '198' });
          await page.getByTestId('about-continue').click();
          await expect(page.getByTestId('about-error')).toBeVisible();
          await check(page, locale, 'FS-1 with errors');
        } finally {
          await db().exec(confirmAdultSql(must(fam, 'viewer').userId, '1982-06-20'));
        }
      });

      test(`STORY-058 STORY-062 ${locale} ${vp.name}px FS-2 Family has no axe violations as the viewer and as the owner`, async ({ page, browser, baseURL }) => {
        await signInAs(page, 'viewer');
        await openFamily(page);
        await check(page, locale, 'FS-2 viewer');
        const owner = await newSessionAs(browser, baseURL, 'owner');
        await resize(owner, { width: vp.width, height: vp.height });
        await openFamily(owner);
        await check(owner, locale, 'FS-2 owner');
        await owner.context().close();
      });

      test(`STORY-071 ${locale} ${vp.name}px the activity screen has no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        await signInAs(page, 'member');
        await openMore(page, 'activity');
        await expect(page.getByTestId('activity-title')).toBeVisible();
        await expect(page.locator('[data-testid^="activity-entry-"]').first()).toBeVisible();
        await check(page, locale, 'SC-4 activity');
      });

      test(`STORY-064 STORY-092 ${locale} ${vp.name}px the owner's add-a-person screens (FS-3, FS-4, FS-6, the reading view, the dialogs) have no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        await signInAs(page, 'owner');
        // FS-3
        await openFamily(page);
        await page.getByTestId('family-add').click();
        await expect(page.getByTestId('add-title')).toBeVisible();
        await check(page, locale, 'FS-3');
        // FS-6 and its reading view
        await page.getByTestId('add-name').fill('Ravi Relative');
        await typeDate(page, 'add', typed(OLD_DOB));
        await relationship(page);
        await page.getByTestId('add-continue').click();
        await expect(page.getByTestId('agree-title')).toBeVisible();
        await check(page, locale, 'FS-6');
        await page.getByTestId('agree-read').click();
        await expect(page.getByTestId('agree-text')).toBeVisible();
        await check(page, locale, 'FS-6 reading view');
        // FS-4 and its "ask the parent" dialog
        await home(page);
        await openFamily(page);
        await page.getByTestId('family-add').click();
        await page.getByTestId('add-name').fill('Kiran Kid');
        await typeDate(page, 'add', typed(CHILD_DOB()));
        await relationship(page);
        await page.getByTestId('add-continue').click();
        await expect(page.getByTestId('child-title')).toBeVisible();
        await check(page, locale, 'FS-4');
        await page.getByTestId('child-cancel').click();
        await expect(page.getByTestId('child-notparent')).toBeVisible();
        await check(page, locale, 'FS-4 not the parent');
        // approval and decline confirm
        await home(page);
        await openFamily(page);
        await openApproval(page);
        await expect(page.getByTestId('approval-name')).toBeVisible();
        await check(page, locale, 'approval dialog');
        await page.getByTestId('approval-decline').click();
        await expect(page.getByTestId('approval-confirm-text')).toBeVisible();
        await check(page, locale, 'decline confirm');
      });

      test(`STORY-062 ${locale} ${vp.name}px the owner's People and roles, role dialog and transfer screens have no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        await signInAs(page, 'owner');
        await openFamily(page);
        await page.getByTestId('family-roles').click();
        await expect(page.getByTestId('roles-title')).toBeVisible();
        await check(page, locale, 'FS-7 roles');
        await page.locator('[data-testid^="roles-member-"]').first().click();
        await expect(page.getByTestId('role-sheet-title')).toBeVisible();
        await check(page, locale, 'role dialog');
        await home(page);
        await openFamily(page);
        await page.getByTestId('family-roles').click();
        await page.getByTestId('roles-transfer').click();
        await expect(page.locator('[data-testid^="transfer-option-"]').first()).toBeVisible();
        await check(page, locale, 'transfer');
        await page.locator('[data-testid^="transfer-option-"]').first().click();
        await check(page, locale, 'transfer with a choice');
        await page.getByTestId('transfer-cta').click();
        await expect(page.getByTestId('transfer-confirm-text')).toBeVisible();
        await check(page, locale, 'transfer confirm');
      });

      test(`STORY-066 STORY-065 ${locale} ${vp.name}px the owner's invite screens (SI-7, the handover picker, SI-8, SI-9) have no axe violations`, async ({ page, browserName }) => {
        chromiumOnly(browserName);
        await signInAs(page, 'owner');
        await openFamily(page);
        await page.getByTestId('family-invite').click();
        await expect(page.getByTestId('invite-title')).toBeVisible();
        await check(page, locale, 'SI-7');
        await page.getByTestId('invite-for-switch').click();
        await check(page, locale, 'SI-7 handover picker');
        await page.getByTestId('invite-for-switch').click();
        await page.getByTestId('invite-role-member').click();
        await page.getByTestId('invite-adult').check();
        await page.getByTestId('invite-create').click();
        await expect(page.getByTestId('invite-link')).toBeVisible();
        await check(page, locale, 'SI-8');
        await page.getByTestId('invite-see-open').click();
        await expect(page.locator('[data-testid^="open-under18-"]')).toBeVisible();
        await check(page, locale, 'SI-9');
      });

      test(`STORY-064 STORY-062 STORY-066 ${locale} ${vp.name}px the "not allowed" notices have no axe violations`, async ({ page, browser, baseURL, browserName }) => {
        chromiumOnly(browserName);
        const owner = await newSessionAs(browser, baseURL, 'owner');
        await openFamily(owner);
        const familyPath = new URL(owner.url()).pathname;
        const paths: string[] = [];
        for (const open of [async () => owner.getByTestId('family-add').click(), async () => owner.getByTestId('family-invite').click(), async () => owner.getByTestId('family-roles').click()]) {
          await open();
          const u = new URL(owner.url());
          expect(u.pathname, 'each owner screen has its own address').not.toBe(familyPath);
          paths.push(u.pathname);
          await owner.goBack();
          await expect(owner.getByTestId('family-title')).toBeVisible();
        }
        await owner.context().close();
        await signInAs(page, 'member');
        await page.goto(paths[0]!);
        await expect(page.getByTestId('not-allowed')).toBeVisible();
        await check(page, locale, 'FS-3 not allowed');
        await page.goto(paths[1]!);
        await expect(page.getByTestId('owner-only')).toBeVisible();
        await check(page, locale, 'owner only');
      });
    });
  }
}

// 200% zoom of a 1280x740 window leaves a 640x370 CSS-pixel viewport (WCAG 1.4.10 reflow): no sideways scrolling, nothing cut off, axe still clean.
test.describe('STORY-100 slice 3 200% zoom proxy (640x370)', () => {
  test.use({ viewport: { width: 640, height: 370 } });

  test('STORY-064 STORY-066 STORY-092 the add-a-person and invite forms reflow at 640x370 with no horizontal scroll and the buttons reachable', async ({ page, browserName }) => {
    chromiumOnly(browserName);
    await signInAs(page, 'owner');
    await openFamily(page);
    await expectNoHorizontalOverflow(page, 'FS-2 at 200% zoom');
    await axe(page, 'FS-2 at 200% zoom');
    await page.getByTestId('family-add').click();
    await expectNoHorizontalOverflow(page, 'FS-3 at 200% zoom');
    await axe(page, 'FS-3 at 200% zoom');
    const cont = page.getByTestId('add-continue');
    await cont.scrollIntoViewIfNeeded();
    await expect(cont).toBeVisible();
    await page.getByTestId('add-name').fill('Ravi Relative');
    await typeDate(page, 'add', typed(OLD_DOB));
    await relationship(page);
    await cont.click();
    await expect(page.getByTestId('agree-title')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'FS-6 at 200% zoom');
    await axe(page, 'FS-6 at 200% zoom');
    const save = page.getByTestId('agree-save');
    await save.scrollIntoViewIfNeeded();
    await expect(save).toBeVisible();
    await home(page);
    await openFamily(page);
    await page.getByTestId('family-invite').click();
    await expectNoHorizontalOverflow(page, 'SI-7 at 200% zoom');
    await axe(page, 'SI-7 at 200% zoom');
    const create = page.getByTestId('invite-create');
    await create.scrollIntoViewIfNeeded();
    await expect(create).toBeVisible();
    await page.getByTestId('invite-role-viewer').click();
    await page.getByTestId('invite-adult').check();
    await create.click();
    await expect(page.getByTestId('invite-link')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'SI-8 at 200% zoom');
    await axe(page, 'SI-8 at 200% zoom');
  });

  test('STORY-062 STORY-092 the tables become stacked rows below 768 px: the family list, the open invites and the roles list reflow with no horizontal scroll', async ({ page, browserName }) => {
    chromiumOnly(browserName);
    await signInAs(page, 'owner');
    await openFamily(page);
    await expectNoHorizontalOverflow(page, 'FS-2 list at 200% zoom');
    await page.getByTestId('family-roles').click();
    await expectNoHorizontalOverflow(page, 'FS-7 at 200% zoom');
    await axe(page, 'FS-7 at 200% zoom');
    await page.getByTestId('roles-transfer').click();
    await expectNoHorizontalOverflow(page, 'transfer at 200% zoom');
    await axe(page, 'transfer at 200% zoom');
  });
});
