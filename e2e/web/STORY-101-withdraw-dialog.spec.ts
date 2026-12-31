// STORY-101 AC9 on the web (web-qa): the withdraw dialog while the server's dates are still on the way. Found through a flaky AC9 run: a Cancel pressed before the dates arrived did
// not stay cancelled (the late answer opened the dialog again), and Cancel moved when the dates were drawn. The preview request is held and released by the test, never delayed by time.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { OLD_DOB, addManagedAdult, must, seedFamily, signInAs, type Family, type Role } from './support/family.ts';

let fam: Family;
let nani: string;
const lookDone = (userId: string) => `do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at')
  then update public.accounts set ui_mode_chosen_at = now() where id = '${userId}'; end if; end $$;`;
test.beforeEach(async () => {
  requireEnv();
  fam = await seedFamily(db(), ['caregiver']);
  for (const r of Object.keys(fam.members)) await db().exec(lookDone(must(fam, r as Role).userId));
  nani = await addManagedAdult(db(), fam, { name: 'Nani Withdraw', dob: OLD_DOB, by: 'caregiver' });
});

/** Holds the preview request. `release()` lets it through and returns once its answer is in the page and two frames have passed. */
async function holdPreview(page: Page): Promise<{ release: () => Promise<void> }> {
  let open: () => void = () => {};
  const gate = new Promise<void>((r) => { open = r; });
  await page.route('**/functions/v1/withdraw-consent-preview', async (route) => {
    if (route.request().method() === 'POST') await gate;
    await route.continue();
  });
  return {
    async release() {
      const answered = page.waitForResponse((r) => r.url().endsWith('/withdraw-consent-preview') && r.request().method() === 'POST');
      open();
      await (await answered).finished();
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    },
  };
}
async function openDialog(page: Page): Promise<void> {
  await signInAs(page, 'owner');
  await page.goto(`/family/person/${nani}`);
  await page.getByTestId('person-withdraw').click();
  await expect(page.getByRole('dialog')).toBeVisible();
}

for (const size of [{ width: 1280, height: 720 }, { width: 768, height: 1024 }, { width: 360, height: 740 }]) {
  test(`STORY-101 AC9 Cancel and Withdraw stay where they are when the dates arrive (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    const preview = await holdPreview(page);
    await openDialog(page);
    await expect(page.getByRole('dialog')).toContainText('Loading...');
    const boxes = async () => ({ cancel: await page.getByTestId('withdraw-cancel').boundingBox(), confirm: await page.getByTestId('withdraw-confirm').boundingBox() });
    const before = await boxes();
    await preview.release();
    await expect(page.getByRole('dialog').getByText(/deleted by/)).toBeVisible();
    expect(await boxes()).toEqual(before);
  });
}

for (const how of ['Cancel', 'Escape'] as const) {
  test(`STORY-101 AC9 ${how} before the dates arrive closes the dialog for good: the late answer does not open it again`, async ({ page }) => {
    const preview = await holdPreview(page);
    await openDialog(page);
    if (how === 'Cancel') await page.getByTestId('withdraw-cancel').click(); else await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await preview.release();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('person-withdraw')).toBeFocused();
  });
}

test('STORY-101 AC9 Escape is off while the withdrawal is being saved: the dialog stays and says how it ended', async ({ page }) => {
  let go = () => {};
  const held = new Promise<void>((done) => { go = done; });
  await page.route('**/functions/v1/withdraw-consent', async (route) => {
    if (route.request().method() === 'POST') await held;
    await route.continue();
  });
  await openDialog(page);
  await expect(page.getByRole('dialog').getByText(/deleted by/)).toBeVisible();
  await page.getByTestId('withdraw-confirm').click();
  await expect(page.getByTestId('withdraw-cancel')).toHaveAttribute('aria-disabled', 'true');
  // Chrome closes a dialog by itself on the third Escape in a row, unless the page keeps the key
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Escape');
  await expect(page.getByTestId('withdraw-confirm')).toBeVisible();
  go();
  await expect(page.getByTestId('withdraw-done')).toBeVisible();
});
