// STORY-067 AC1, AC7, AC9, AC11 on the web: open the link, preview, consent, Google (stand-in), claim, hook, redeem, land in the
// family. Also: the token leaves the address bar, the pasted-link path, and the generic invite problem screen.
// AC10 (verified Android App Link) is Android-only and deferred: SLICE2_ACCEPTANCE.md section 2.
import { expect, test } from '@playwright/test';
import { NOTHING_NEW, counts, freshFamily, joinThroughFlow, newInvite } from '../support/flow.ts';
import { IDENTITIES } from '../support/standin-oidc.ts';
import { completeAboutYou, db, expectNoAxeViolations, installStandIn, inviteUrl, requireEnv, setIdentity } from './support/app.ts';

test.describe.configure({ mode: 'serial' });
test.beforeEach(async () => { requireEnv(); await freshFamily(db()); await setIdentity('sister'); });

async function acceptConsent(page: import('@playwright/test').Page) {
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-agree').click();
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-acknowledge').click();
  await completeAboutYou(page); // STORY-100: FS-1 comes first after joining
}

test.describe('STORY-067 accept an invite (web)', () => {
  test('STORY-067 AC11 preview, consent, Google, claim, hook and redeem land the user in the family with the invite\'s role', async ({ page }) => {
    const token = await newInvite(db(), { role: 'caregiver' });
    await installStandIn(page);
    await page.goto(inviteUrl(token));
    await expect(page.getByTestId('invite-preview')).toBeVisible();
    await expectNoAxeViolations(page, 'invite preview');
    await page.getByTestId('invite-join').click();
    await acceptConsent(page);
    await expect(page.getByTestId('home-title')).toBeVisible();
    expect(await db().rows(`select m.role from public.memberships m join auth.users u on u.id = m.account_id where u.email = '${IDENTITIES.sister!.email}'`)).toEqual([['caregiver']]);
    expect(await db().rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['1']]);
  });

  test('STORY-067 M10 the invite token never appears in any URL or Referer and is only ever sent in a POST body to /functions/v1/*; no other origin is contacted', async ({ page }) => {
    const token = await newInvite(db());
    await installStandIn(page);
    const seen: Array<{ url: string; method: string; referer: string | undefined; body: string }> = [];
    page.on('request', (r) => seen.push({ url: r.url(), method: r.method(), referer: r.headers()['referer'], body: r.postData() ?? '' }));
    await page.goto(inviteUrl(token));
    await page.getByTestId('invite-join').click();
    await acceptConsent(page);
    await expect(page.getByTestId('home-title')).toBeVisible();
    for (const r of seen) {
      expect(r.url, 'token in a URL').not.toContain(token);
      expect(r.referer ?? '', 'token in a Referer').not.toContain(token);
      if (r.body.includes(token)) {
        expect(r.method).toBe('POST');
        expect(new URL(r.url).pathname).toMatch(/^\/functions\/v1\/(invite-preview|prepare-invite|redeem-invite)$/);
      }
    }
    const origins = new Set(seen.map((r) => new URL(r.url)).filter((u) => u.protocol.startsWith('http')).map((u) => u.origin));
    const allowed = new Set([new URL(page.url()).origin, new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin]);
    expect([...origins].filter((o) => !allowed.has(o))).toEqual([]);
  });

  test('STORY-067 AC1 the preview shows only the family name, the inviter\'s first name and the member count, and stores nothing', async ({ page }) => {
    const token = await newInvite(db());
    await installStandIn(page);
    await page.goto(inviteUrl(token));
    const text = await page.getByTestId('invite-preview').innerText();
    expect(text).toContain('Olive');
    expect(text).toContain('Test family');
    expect(text).not.toMatch(/Owner|example\.test|caregiver/i);
    expect(await counts(db(), IDENTITIES.sister!.email)).toEqual([...NOTHING_NEW]);
  });

  test('STORY-067 the invite token is removed from the address bar after the page reads it, and the page sends no referrer', async ({ page }) => {
    const token = await newInvite(db());
    await installStandIn(page);
    await page.goto(inviteUrl(token));
    await expect(page.getByTestId('invite-preview')).toBeVisible();
    expect(page.url()).not.toContain(token);
    expect(await page.evaluate(() => location.hash)).not.toContain('t=');
    await expect(page.locator('meta[name="referrer"]')).toHaveAttribute('content', 'no-referrer');
  });

  test('STORY-067 AC7 an unknown, a used and an expired link all show the same generic "This invite can\'t be used" screen', async ({ page }) => {
    const bad = [await newInvite(db(), { used: true }), await newInvite(db(), { expiresAt: `now() - interval '1 second'` }), 'A'.repeat(43)];
    const seen: string[] = [];
    await installStandIn(page);
    for (const token of bad) {
      await page.goto(inviteUrl(token));
      await expect(page.getByTestId('invite-problem')).toBeVisible();
      seen.push(await page.getByTestId('invite-problem').innerText());
    }
    expect(seen[0]).toContain("This invite can't be used");
    expect(seen[1]).toBe(seen[0]);
    expect(seen[2]).toBe(seen[0]);
    await expectNoAxeViolations(page, 'invite problem');
  });

  test('STORY-067 a pasted invite link on the sign-in screen leads to the preview; text that is not an invite link is explained', async ({ page }) => {
    const token = await newInvite(db());
    await installStandIn(page);
    await page.goto('/');
    await page.getByTestId('signin-use-invite').click(); // the field opens from its button (STORY-133)
    await page.getByTestId('invite-link-input').fill('hello');
    await page.getByTestId('invite-link-use').click();
    await expect(page.getByTestId('invite-link-error')).toHaveText('This is not an invite link. Check that you copied all of it.');
    await page.getByTestId('invite-link-input').fill(`${new URL(page.url()).origin}${inviteUrl(token)}`);
    await page.getByTestId('invite-link-use').click();
    await expect(page.getByTestId('invite-preview')).toBeVisible();
  });

  test('STORY-067 AC9 a signed-in member who opens another invite link is told "You\'re already in a family" and nothing changes', async ({ page }) => {
    await joinThroughFlow(db(), 'sister');
    const second = await newInvite(db());
    await installStandIn(page);
    await page.goto('/');
    await page.getByTestId('signin-google').click();
    await expect(page.getByTestId('home-title')).toBeVisible();
    await page.goto(inviteUrl(second));
    await expect(page.getByTestId('invite-problem')).toContainText("You're already in a family");
    expect(await db().rows(`select count(*) from public.invites where used_at is not null`)).toEqual([['1']]);
  });
});
