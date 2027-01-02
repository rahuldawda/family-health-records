// STORY-121 on the web: the sidebar with words or icons only, its tips, the account at its end, one left edge for every page beside it, and the invite page's words. Made-up people only.
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';
import { WHO, expectNoHorizontalOverflow, newInviteFor, seedFamily, signInAs, type Family } from './support/family.ts';
import { pageAnswered, resize } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['member']); });
test.setTimeout(180_000); // AC7 opens up to 28 pages and the others scan with axe; on a busy machine that is more than the usual 30 seconds

const LOOKS = ['standard', 'calm'] as const;
const T = (page: Page, id: string) => page.getByTestId(id);
const small = (page: Page) => page.locator('.sidebar[data-small]');
async function open(page: Page, look: (typeof LOOKS)[number], width = 1280, height = 800): Promise<void> {
  await page.setViewportSize({ width, height });
  await db().exec(`update public.accounts set ui_mode = '${look}', ui_mode_chosen_at = now() where id = '${fam.owner.userId}';`);
  await signInAs(page, 'owner');
  await expect(T(page, look === 'calm' ? 'calm-tab-home' : 'nav-home')).toBeVisible();
  await expect(T(page, 'disclaimer-footer')).toBeVisible();
}
const home = (look: string) => (look === 'calm' ? 'calm-tab-home' : 'nav-home');

for (const look of LOOKS) {
  test.describe(`STORY-121 the sidebar, ${look}`, () => {
    test(`STORY-121 AC1 AC2 AC3 ${look}: words or icons, the focus stays on the button, and the choice is there after a reload`, async ({ page }) => {
      await open(page, look);
      const toggle = T(page, 'sidebar-toggle');
      const wide = (await page.locator('.sidebar').boundingBox())!.width;
      expect(wide, 'Calm: narrower than before (14rem); Standard: 13rem (STORY-133)').toBeLessThanOrEqual(look === 'calm' ? 223 : 208);
      await expect(toggle).toHaveAccessibleName('Hide words');
      if (look === 'calm') expect(await toggle.locator('.side-words').evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; }), 'on one line').toBe(1);
      const starts = await page.locator('.sidebar [data-word]').evaluateAll((words) => words.map((w) => { const r = document.createRange(); r.selectNodeContents(w.firstChild!); return r.getBoundingClientRect().left; }));
      expect(starts.length).toBeGreaterThanOrEqual(3);
      expect(Math.max(...starts) - Math.min(...starts), 'the words start below each other').toBeLessThan(1);
      await expectNoAxeViolations(page, `${look} sidebar with words`);
      await toggle.focus(); await page.keyboard.press('Enter');
      await expect(small(page)).toHaveCount(1);
      await expect(toggle).toBeFocused();
      await expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect((await page.locator('.sidebar').boundingBox())!.width).toBeLessThanOrEqual(look === 'calm' ? 82 : 84);
      const least = look === 'calm' ? 72 : 36; // Standard: the laptop size (STORY-128)
      for (const id of ['sidebar-toggle', home(look), 'account-open']) { const b = (await T(page, id).boundingBox())!; expect(Math.min(b.width, b.height), id).toBeGreaterThanOrEqual(least - 0.5); }
      await expectNoAxeViolations(page, `${look} sidebar with icons`);
      await page.reload();
      await expect(small(page)).toHaveCount(1);
      await T(page, 'sidebar-toggle').click();
      await expect(small(page)).toHaveCount(0);
    });

    test(`STORY-121 AC2 ${look}: with icons only, each button keeps its name and shows it on hover and on keyboard focus; Escape hides it`, async ({ page }) => {
      await open(page, look);
      await T(page, 'sidebar-toggle').focus(); await page.keyboard.press('Enter');
      const tip = T(page, 'sidebar-tip');
      // Standard: the button stands below the destinations (STORY-133), so the keyboard starts at the first of them
      if (look === 'standard') { await T(page, 'nav-home').focus(); await page.keyboard.press('Shift+Tab'); }
      for (const name of look === 'calm' ? ['Home', 'Reports', 'Trends'] : ['Home', 'Reports', 'Trends', 'Family', 'Activity']) {
        await page.keyboard.press('Tab');
        await expect(page.getByRole(look === 'calm' ? 'link' : 'button', { name, exact: true })).toBeFocused();
        await expect(tip).toHaveText(name);
      }
      await page.keyboard.press('Escape');
      await expect(tip).toHaveCount(0);
      await T(page, home(look)).hover();
      await expect(tip).toHaveText('Home');
      const b = (await tip.locator('span').boundingBox())!;
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); // the pointer can go onto it
      await expect(tip).toHaveText('Home');
    });

    test(`STORY-121 AC4 ${look}: the account at the end opens, closes with Escape and a press outside, leads to Settings, and signs out`, async ({ page }) => {
      await open(page, look);
      const account = T(page, 'account-open'); const panel = T(page, 'account-panel');
      await expect(account).toContainText(WHO.owner.name);
      await account.click();
      await expect(panel).toContainText(WHO.owner.name);
      await expect(T(page, 'account-email')).toHaveText(WHO.owner.email);
      expect(page.url() + (await page.title())).not.toContain('@');
      expect(await panel.locator('img').count()).toBe(0);
      await expectNoAxeViolations(page, `${look} account open`);
      await page.keyboard.press('Tab'); await expect(T(page, 'account-settings')).toBeFocused();
      await page.keyboard.press('Escape'); await expect(panel).toHaveCount(0); await expect(account).toBeFocused();
      await account.click(); await page.mouse.click(1200, 400); await expect(panel).toHaveCount(0);
      await account.click(); await T(page, 'account-settings').click();
      await expect(T(page, 'settings-your-privacy')).toBeVisible();
      await T(page, 'account-open').click(); await T(page, 'account-signout').click();
      await expect(page.getByTestId('continue-with-google').or(page.getByRole('button', { name: /google/i })).first()).toBeVisible();
      await expect(page.locator('.sidebar')).toHaveCount(0);
    });

    test(`STORY-121 AC5 ${look}: in a short window the pages scroll and the button and the account stay; large text cuts nothing`, async ({ page }) => {
      await open(page, look, 1280, 320);
      for (const id of ['sidebar-toggle', 'account-open']) await expect(T(page, id)).toBeInViewport({ ratio: 1 });
      const last = T(page, look === 'calm' ? 'calm-tab-trends' : 'nav-activity');
      // scrolled as a hand does it: on focus alone Firefox leaves a row that is already half in view where it is
      await last.focus(); await expect(last, 'the keyboard never lands on a row out of sight').toBeInViewport();
      await last.scrollIntoViewIfNeeded(); await expect(last).toBeInViewport({ ratio: 1 });
      for (const id of ['sidebar-toggle', 'account-open']) await expect(T(page, id), 'it stays while the rows scroll').toBeInViewport({ ratio: 1 });
      await resize(page, { width: 1280, height: 800 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; }); await pageAnswered(page);
      await expectNoHorizontalOverflow(page, `${look} at 130% text`);
    });

    test(`STORY-121 AC6 ${look}: on a phone there is the bar at the bottom and nothing else of the sidebar, also after icons were chosen`, async ({ page }) => {
      await open(page, look);
      await T(page, 'sidebar-toggle').click();
      await resize(page, { width: 412, height: 800 });
      await expect(T(page, 'sidebar-toggle')).toHaveCount(0);
      await expect(T(page, 'account-open')).toHaveCount(0);
      const bar = (await page.locator('.appnav, .calm-tabs').boundingBox())!;
      expect(Math.round(bar.y + bar.height)).toBe(800); expect(Math.round(bar.width)).toBe(412);
      await page.goto('/settings');
      await expect(T(page, 'settings-your-privacy')).toBeVisible();
      await expect(page.getByRole('navigation')).toHaveCount(0);
    });

    test(`STORY-121 AC7 ${look}: every page starts at one left edge beside the sidebar, in both states`, async ({ page }) => {
      await open(page, look, 1440, 900);
      const paths = ['/', '/reports', '/trends', '/family', '/emergency', '/values-to-check', '/settings', '/settings/privacy', '/settings/look', '/settings/about', '/settings/privacy/download', ...(look === 'standard' ? ['/activity', '/family/invite'] : [])];
      for (const icons of [false, true]) {
        if (icons) await T(page, 'sidebar-toggle').click();
        const widths = new Set<number>(); // the current word is bold, and that changes nothing
        for (const path of paths) {
          await page.goto(path);
          await expect(T(page, 'sidebar-toggle')).toBeVisible();
          // polled: a page that is still loading draws its title anew
          const edge = () => page.evaluate(() => {
            const h1 = document.querySelector('main h1, .nav-content h1, .calm-page h1'); if (!h1) return null;
            const words = document.createRange(); words.selectNodeContents(h1);
            // an arrow before the title: its picture, 8 px inside its button, stands at the edge (STORY-133)
            const arrow = document.querySelector('.look-top > .look-back, .btn-back:has(+ h1)');
            const left = arrow && arrow.getBoundingClientRect().width < 60 ? arrow.getBoundingClientRect().left + 8 : words.getBoundingClientRect().left;
            return Math.round(left - document.querySelector('.sidebar')!.getBoundingClientRect().right);
          });
          await expect.poll(edge, { message: `${path} with ${icons ? 'icons' : 'words'}` }).toBe(look === 'calm' ? 16 : 24);
          widths.add(Math.round((await page.locator('.sidebar').boundingBox())!.width));
          // Calm's pages are as wide as they were before the sidebar: 38rem with their side room; "Values to check", whose side room is outside `main`, 36rem. Home has two columns.
          if (look === 'calm' && path !== '/') expect((await page.locator('main').first().boundingBox())!.width, `${path} is no wider than before`).toBeLessThanOrEqual((path === '/values-to-check' ? 36 : 38) * 16 + 1);
        }
        expect([...widths], 'one width on every page').toHaveLength(1);
      }
    });
  });
}

test.describe('STORY-121 the invite page', () => {
  const invite = async (page: Page, token: string) => { await setIdentity('brother'); await installStandIn(page); await page.goto(inviteUrl(token)); await expect(T(page, 'invite-preview')).toBeVisible(); };

  test('STORY-121 AC8 AC9 the title names the family once; who invited is under it, and is left out for an invite that has no inviter', async ({ page }) => {
    const token = await newInviteFor(db(), fam, { role: 'member' });
    await invite(page, token);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Invite to join family ".+"$/);
    await expect(T(page, 'invite-from')).toHaveText('Olive invited you.'); // and no number of people (compliance row F30)
    await expect(page).toHaveTitle(/^Join a family/); // the family's name is not in the browser's history
    await expectNoAxeViolations(page, 'invite page');
    await db().exec('update public.invites set created_by = null;'); // as the set-up script makes the first invite
    await page.goto('about:blank'); await page.goto(inviteUrl(token));
    await expect(T(page, 'invite-from')).toHaveCount(0);
  });

  test('STORY-121 AC8 a long family name wraps at 320 px and stays in the window', async ({ page }) => {
    await db().exec(`update public.groups set name = 'The "Test" family of Longestvillagenameinthewholedistrict' where id = '${fam.groupId}';`);
    await page.setViewportSize({ width: 320, height: 640 });
    await invite(page, await newInviteFor(db(), fam, { role: 'member' }));
    await expectNoHorizontalOverflow(page, 'invite page at 320 px');
  });
});
