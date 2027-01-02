// STORY-066 on the web (web-qa): the owner makes an invite (SI-7), sees it ready (SI-8) and lists the open ones (SI-9). AC1 (link shape, token in the fragment, hash
// only), AC2 and AC3 (QR, "Copy link", "Expires on", "Works once"), AC4 (never an owner), AC5 (the open list and the under-18 row), AC7 (the age confirmation
// gates "Create invite"), STORY-065 AC10 (the handover picker lists managed adults only) and the way a person then uses the link. Also the security checks the
// slice asks of the web: no token in any URL or Referer, a CSP on the pages, the account-deletion page reachable. Synthetic people only.
import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv, setIdentity, installStandIn } from './support/app.ts';
import {
  CHILD_DOB, OLD_DOB, WHO, acceptConsent, addChild, addManagedAdult, addressOf, failWrites, newSessionAs, openFamily, seedFamily, signInAs, tabTo, typeDate, typed,
  watchWrites, type Family, type Role,
} from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver']); });

const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');
async function toInviteForm(page: Page) {
  await openFamily(page);
  await page.getByTestId('family-invite').click();
  await expect(page.getByTestId('invite-title')).toBeVisible();
}
async function makeInvite(page: Page, role: 'caregiver' | 'member' | 'viewer') {
  await page.getByTestId(`invite-role-${role}`).click();
  await page.getByTestId('invite-adult').check();
  await page.getByTestId('invite-create').click();
  await expect(page.getByTestId('invite-link')).toBeVisible();
  const link = (await page.getByTestId('invite-link').innerText()).trim();
  return { link, token: /#t=([A-Za-z0-9_-]{43})$/.exec(link)?.[1] ?? '' };
}
const inviteRow = async (token: string) => db().rows(`select role, created_by = '${fam.owner.userId}', used_at is null, adult_confirmed_at is not null, claim_profile_id is null,
  expires_at between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour' from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);

test.describe('STORY-066 invite someone (web)', () => {
  test('STORY-066 AC4 the owner offers Caregiver, Member and Viewer and never Owner, and there is no handover switch while no managed adult exists', async ({ page }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    await expect(page.locator('[data-testid^="invite-role-"]')).toHaveCount(3);
    for (const r of ['caregiver', 'member', 'viewer']) await expect(page.getByTestId(`invite-role-${r}`)).toBeVisible();
    await expect(page.getByTestId('invite-role-owner')).toHaveCount(0);
    await expect(page.getByRole('radio', { name: /owner/i })).toHaveCount(0);
    await expect(page.getByTestId('invite-for-switch')).toHaveCount(0);
  });

  test('STORY-066 AC7 "Create invite" stays disabled until a role is chosen and the person is confirmed 18 or older; pressing it early sends nothing', async ({ page }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    const writes = watchWrites(page);
    const create = page.getByTestId('invite-create');
    await expect(create).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('invite-reason')).toHaveText('Choose a role first');
    await expect(page.getByTestId('invite-adult')).not.toBeChecked();
    await create.click({ force: true }); // aria-disabled: Playwright would wait for it to be enabled
    await page.getByTestId('invite-role-member').click();
    await expect(page.getByTestId('invite-reason')).toHaveText('Tick that this person is 18 or older');
    await expect(create).toHaveAttribute('aria-disabled', 'true');
    await create.click({ force: true });
    expect(writes.count(), 'nothing is sent before both are done').toBe(0);
    expect(await db().rows(`select count(*) from public.invites where used_at is null and created_by = '${fam.owner.userId}'`)).toEqual([['0']]); // the caregiver's seed invite is used: no invite is open
    await page.getByTestId('invite-adult').check();
    await expect(create).not.toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByRole('checkbox', { name: 'This person is 18 or older' })).toBeChecked();
  });

  test('STORY-066 AC1 AC2 AC3 AC7 a created invite shows the link, a QR with a text alternative, "Expires on", "Works once" and "Copy link"; only the hash is stored', async ({ page, context, browserName, baseURL }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    const seen: Array<{ url: string; referer: string | undefined; body: string; method: string }> = [];
    page.on('request', (r) => seen.push({ url: r.url(), referer: r.headers()['referer'], body: r.postData() ?? '', method: r.method() }));
    const { link, token } = await makeInvite(page, 'member');
    expect(token, 'the link carries a 43-character token in the fragment').toHaveLength(43);
    expect(link).toMatch(/\/join#t=[A-Za-z0-9_-]{43}$/);
    if (process.env.WEB_ORIGIN) expect(link.startsWith(`${process.env.WEB_ORIGIN.replace(/\/$/, '')}/join#t=`)).toBe(true);
    else expect(link.startsWith(baseURL ?? '')).toBe(true);
    await expect(page.locator('h1')).toBeFocused();
    expect(await inviteRow(token)).toEqual([['member', 't', 't', 't', 't', 't']]);
    expect(await db().rows(`select count(*) from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`)).toEqual([['1']]);
    // the exact text lines
    await expect(page.getByTestId('invite-once')).toHaveText('Works once');
    const expires = (await page.getByTestId('invite-expires').innerText()).trim();
    const when = (await db().rows(`select to_char(expires_at at time zone 'Asia/Kolkata', 'FMDD Mon YYYY'), to_char(expires_at at time zone 'UTC', 'FMDD Mon YYYY') from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`))[0]!;
    expect([`Expires on ${when[0]}`, `Expires on ${when[1]}`], 'seven days from now, in India or UTC time').toContain(expires);
    // the QR: an image-like element with the text alternative, big enough to scan, and no text baked in
    const qr = page.getByTestId('invite-qr');
    await expect(qr).toBeVisible();
    await expect(page.getByRole('img', { name: 'QR code for the invite link; use Copy link to send the link instead' })).toBeVisible();
    const box = (await qr.boundingBox())!;
    expect(Math.min(box.width, box.height), 'the QR is at least 200 px').toBeGreaterThanOrEqual(200);
    await expect(page.getByTestId('invite-share')).toHaveText('Copy link');
    await expect(page.getByTestId('invite-see-open')).toBeVisible();
    // "Copy link" copies only the link; it is announced in a live region
    if (browserName === 'chromium') {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await page.getByTestId('invite-share').click();
      await expect(page.getByRole('status')).toContainText(/copied/i);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
    } else {
      await page.getByTestId('invite-share').click();
      await expect(page.getByRole('status').or(page.getByText('Your browser would not copy it. Select the link and copy it.')).first()).toBeVisible();
    }
    // the token is never in any URL or Referer; a request body holds it at most as the server's answer is shown, never sent back to anywhere else
    for (const r of seen) {
      expect(r.url, 'token in a URL').not.toContain(token);
      expect(r.referer ?? '', 'token in a Referer').not.toContain(token);
      expect(r.url, 'hash of the token in a URL').not.toContain(sha(token));
      expect(r.body, 'token sent to a server').not.toContain(token);
    }
    expect(page.url()).not.toContain(token);
    expect(await page.title()).not.toContain(token);
  });

  test('STORY-066 AC1 the created link works: a new person opens it, joins, does FS-1 first and arrives with the invite\'s role', async ({ page, browser, baseURL }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    const { link } = await makeInvite(page, 'viewer');
    const fresh = await (await browser.newContext(baseURL ? { baseURL } : {})).newPage();
    await setIdentity('brother');
    await installStandIn(fresh);
    const u = new URL(link);
    await fresh.goto(u.pathname + u.hash);
    await expect(fresh.getByTestId('invite-preview')).toContainText('Olive');
    await expect(fresh.getByText('This invite is for someone 18 or older.')).toBeVisible(); // the line sits under the preview block, not inside it
    await fresh.getByTestId('invite-join').click();
    await acceptConsent(fresh);
    await expect(fresh.getByTestId('about-you-title')).toBeVisible();
    await typeDate(fresh, 'about', typed({ y: 1985, m: 7, d: 4 }));
    await fresh.getByTestId('about-continue').click();
    await expect(fresh.getByTestId('home-title')).toBeVisible();
    expect(await db().rows(`select m.role from public.memberships m join auth.users u on u.id = m.account_id where u.email = '${WHO.member.email}'`)).toEqual([['viewer']]);
    expect(await db().rows(`select count(*) from public.invites where used_at is not null and created_by = '${fam.owner.userId}'`)).toEqual([['2']]); // the caregiver's seed invite and this one
    await fresh.context().close();
  });

  test('STORY-066 error: a failed create shows "We could not make the invite. Try again." and no link', async ({ page }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    await page.getByTestId('invite-role-member').click();
    await page.getByTestId('invite-adult').check();
    const restore = await failWrites(page);
    await page.getByTestId('invite-create').click();
    await expect(page.getByTestId('invite-banner')).toHaveText('We could not make the invite. Try again.');
    await expect(page.getByTestId('invite-link')).toHaveCount(0);
    await expect(page.getByTestId('invite-banner')).not.toContainText('/join');
    await restore();
  });

  test('STORY-066 offline: "Create invite" is disabled with the reason "Needs a connection"', async ({ page, context }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    await page.getByTestId('invite-role-member').click();
    await page.getByTestId('invite-adult').check();
    await context.setOffline(true);
    await expect(page.getByTestId('invite-create')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.getByTestId('invite-reason')).toHaveText('Needs a connection');
    await context.setOffline(false);
  });

  test('STORY-066 AC5 the open list shows the role, "New person" and the expiry; an under-18 refusal is one fixed sentence with "Add a person"; used and expired invites are not listed; no cancel control', async ({ page }) => {
    await db().exec(`
      insert into public.invites (group_id, token_hash, role, created_by, expires_at, used_at, used_by, refused_reason)
        values ('${fam.groupId}', sha256(convert_to('under18-token-${'x'.repeat(30)}', 'UTF8')), 'member', '${fam.owner.userId}', now() + interval '3 days', now() - interval '1 hour', null, 'under_18');
      insert into public.invites (group_id, token_hash, role, created_by, expires_at)
        values ('${fam.groupId}', sha256(convert_to('expired-token-${'y'.repeat(30)}', 'UTF8')), 'viewer', '${fam.owner.userId}', now() - interval '1 day');`);
    await signInAs(page, 'owner');
    await toInviteForm(page);
    const { token } = await makeInvite(page, 'caregiver');
    await page.getByTestId('invite-see-open').click();
    const open = page.locator('[data-testid^="open-invite-"]:not(:has([data-testid^="open-under18-"]))'); // the under-18 row is also an open-invite-<id> row
    await expect(open).toHaveCount(1);
    await expect(open).toContainText('Caregiver');
    await expect(open).toContainText('New person');
    await expect(open).toContainText(/Expires on \d{1,2} [A-Z][a-z]{2} \d{4}/);
    const under = page.locator('[data-testid^="open-under18-"]');
    await expect(under).toHaveCount(1);
    await expect(under).toHaveText('This person could not join. They must be 18 or older. You can add them as a child instead.');
    await expect(page.getByRole('button', { name: /cancel|revoke|delete|withdraw/i })).toHaveCount(0);
    await expect(page.getByText(token)).toHaveCount(0);
    await expect(page.getByTestId('open-empty')).toHaveCount(0);
    await page.getByTestId('open-add-person').click();
    await expect(page.getByTestId('add-title')).toBeVisible();
  });

  test('STORY-066 AC5 with no open invite the list says "No open invites"', async ({ page }) => {
    await signInAs(page, 'owner');
    await toInviteForm(page);
    await page.getByTestId('invite-role-viewer').click();
    await page.getByTestId('invite-adult').check();
    // the list is reached from the ready screen; the invite is then removed so the list is empty when it loads
    const { token } = await makeInvite(page, 'viewer');
    await db().exec(`delete from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`);
    await page.getByTestId('invite-see-open').click();
    await expect(page.getByTestId('open-empty')).toHaveText('No open invites');
    await expect(page.locator('[data-testid^="open-invite-"]')).toHaveCount(0);
  });

  test('STORY-065 AC10 the handover picker offers only managed adults with no sign-in (never a child, never someone with an account) and the invite names that profile', async ({ page }) => {
    const zed = await addManagedAdult(db(), fam, { name: 'Zed Elder', dob: OLD_DOB, relationship: 'grandparent' });
    await addChild(db(), fam, { name: 'Kiran Kid', dob: CHILD_DOB(), by: 'owner' });
    await signInAs(page, 'owner');
    await toInviteForm(page);
    await expect(page.getByTestId('invite-for-switch')).toHaveText('This is for someone already in the app without a phone');
    await expect(page.locator('[data-testid^="invite-for-"]:not([data-testid="invite-for-switch"])')).toHaveCount(0);
    await page.getByTestId('invite-for-switch').click();
    const picks = page.locator('[data-testid^="invite-for-"]:not([data-testid="invite-for-switch"])');
    await expect(picks).toHaveCount(1);
    await expect(picks).toContainText('Zed Elder');
    for (const other of [WHO.caregiver.name, 'Kiran Kid']) await expect(page.getByText(other)).toHaveCount(0);
    const main = page.locator('main'); await expect(main.getByText('Zed Elder')).not.toHaveCount(0); // the picker is in here
    await expect(main.getByText(WHO.owner.name)).toHaveCount(0); // the sidebar names the signed-in person (STORY-121)
    await picks.click();
    await page.getByTestId('invite-email').fill('zed.elder@example.test'); // R13: the invite is for that Google account only
    const { token } = await makeInvite(page, 'member');
    expect(await db().rows(`select claim_profile_id = '${zed}' from public.invites where token_hash = sha256(convert_to('${token}', 'UTF8'))`)).toEqual([['t']]);
    await page.getByTestId('invite-see-open').click();
    await expect(page.locator('[data-testid^="open-invite-"]')).toContainText('Zed Elder');
  });

  for (const role of ['caregiver', 'member', 'viewer'] as const) {
    test(`STORY-066 cells 9 to 11 a ${role} has no "Invite someone" row, and a stale link to SI-7 says "Only the owner can do this"`, async ({ page, browser, baseURL }) => {
      fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']);
      const owner = await newSessionAs(browser, baseURL, 'owner');
      await openFamily(owner);
      const familyPath = new URL(owner.url()).pathname;
      await owner.getByTestId('family-invite').click();
      await expect(owner.getByTestId('invite-title')).toBeVisible();
      const stale = addressOf(owner, familyPath);
      await owner.context().close();
      await signInAs(page, role);
      await openFamily(page);
      await expect(page.getByTestId('family-invite')).toHaveCount(0);
      await page.goto(stale);
      await expect(page.getByTestId('owner-only')).toHaveText('Only the owner can do this');
      await expect(page.getByTestId('invite-title')).toHaveCount(0);
      await expect(page.locator('[data-testid^="invite-role-"]')).toHaveCount(0);
    });
  }

  test('STORY-066 keyboard only: the invite is made with Tab, arrow keys, Space and Enter, and focus lands on the heading of the ready screen', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'keyboard-only run is chromium only (Safari and Firefox tab differently by platform setting)');
    await signInAs(page, 'owner');
    await openFamily(page);
    await tabTo(page, 'family-invite');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('invite-title')).toBeVisible();
    await tabTo(page, 'invite-create');
    await page.keyboard.press('Enter'); // disabled but focusable: the reason is reachable
    await expect(page.getByTestId('invite-reason')).toHaveText('Choose a role first');
    await page.getByTestId('invite-role-caregiver').focus();
    await page.keyboard.press('ArrowDown'); // radio pattern: arrows move and select
    await expect(page.getByTestId('invite-role-member')).toBeChecked();
    await tabTo(page, 'invite-adult');
    await page.keyboard.press('Space');
    await expect(page.getByTestId('invite-adult')).toBeChecked();
    await tabTo(page, 'invite-create');
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('invite-link')).toBeVisible();
    await expect(page.locator('h1')).toBeFocused();
    await tabTo(page, 'invite-share');
    await tabTo(page, 'invite-see-open');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-testid^="open-invite-"]')).toHaveCount(1);
  });
});

test.describe('STORY-066 the web checks of the slice: tokens, CSP, account deletion', () => {
  test('STORY-066 no token of any kind appears in a URL or Referer while the owner works through the family screens, and none is left in the address bar', async ({ page }) => {
    const urls: string[] = [];
    const referers: string[] = [];
    page.on('request', (r) => { urls.push(r.url()); const ref = r.headers()['referer']; if (ref) referers.push(ref); });
    await signInAs(page, 'owner');
    await openFamily(page);
    await page.getByTestId('family-roles').click();
    await expect(page.getByTestId('roles-title')).toBeVisible();
    await page.goBack();
    await page.getByTestId('family-invite').click();
    const { token } = await makeInvite(page, 'member');
    for (const u of [...urls, ...referers, page.url()]) {
      expect(u, 'a URL or Referer carries a token').not.toMatch(/eyJ[A-Za-z0-9_-]{10,}|[?&#](access_token|refresh_token|id_token|token|t)=/); // as parameter names: grant_type=id_token is a value, not a token
      expect(u).not.toContain(token);
    }
  });

  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const satisfies readonly Role[]) {
    test(`STORY-066 the account-deletion page is reachable for the ${role} while signed in, with one heading and no sign-in loop`, async ({ page }) => {
      fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); // this file's beforeEach seeds the caregiver only
      await signInAs(page, role);
      const res = await page.goto('/delete-account');
      expect(res?.status()).toBe(200);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByTestId('signin-google')).toHaveCount(0);
      await expect(page.getByTestId('about-you-title')).toHaveCount(0);
    });
  }

  test('STORY-066 the page carries a Content-Security-Policy with no unsafe-inline or unsafe-eval in script-src on the invite screens too, and loads no script from another origin', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()); });
    await signInAs(page, 'owner');
    await toInviteForm(page);
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp, 'CSP meta tag').toBeTruthy();
    const script = /(?:^|;)\s*script-src\s+([^;]*)/.exec(csp!)?.[1] ?? /(?:^|;)\s*default-src\s+([^;]*)/.exec(csp!)?.[1] ?? '';
    expect(script).not.toBe('');
    expect(script).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
    const origin = new URL(page.url()).origin;
    expect(scripts.filter((u) => new URL(u).origin !== origin)).toEqual([]);
    expect(await page.locator('meta[name="referrer"]').getAttribute('content')).toBe('no-referrer');
  });
});
