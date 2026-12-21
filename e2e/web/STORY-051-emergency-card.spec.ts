// STORY-051 AC5 and security R8 (web, S5-B3): the card in two clicks from Home, and the web keeps nothing. UNRUN until the card screens are built (needs local Supabase and the stand-in).
// Ids: docs/testing/s5/S5-B3.md (home-emergency, ec-whose, ec-person-<profileId>, ec-card, ec-call, ec-offline-web). Synthetic values only.
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';

const SECRETS = ['Zebulon Contactperson', '70000 11223', 'Synthetic Peanut Allergy'];

async function seedCard(profileId: string) {
  await db().exec(`insert into public.emergency_cards (profile_id, blood_group, allergies, contact_name, contact_relationship, contact_phone, contact_told_at)
    values ('${profileId}', 'O+', array['Synthetic Peanut Allergy'], 'Zebulon Contactperson', 'Sister', '+91 70000 11223', now())`);
}
/** everything the page keeps in the browser, as one text */
async function browserStorage(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const out: unknown[] = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })];
    const dbs = (await indexedDB.databases?.()) ?? [];
    out.push(JSON.stringify(dbs));
    for (const d of dbs) {
      if (!d.name) continue;
      await new Promise<void>((res) => {
        const r = indexedDB.open(d.name!);
        r.onerror = () => res();
        r.onsuccess = () => {
          const conn = r.result; const names = [...conn.objectStoreNames];
          if (names.length === 0) { conn.close(); res(); return; }
          const tx = conn.transaction(names, 'readonly'); let left = names.length;
          const one = () => { left -= 1; if (left === 0) { conn.close(); res(); } };
          for (const n of names) { const g = tx.objectStore(n).getAll(); g.onsuccess = () => { out.push(JSON.stringify(g.result)); one(); }; g.onerror = one; }
        };
      });
    }
    for (const name of await caches.keys()) { const c = await caches.open(name); for (const req of await c.keys()) { const resp = await c.match(req); out.push(req.url, resp ? await resp.clone().text() : ''); } }
    return out.join('\n');
  });
}

test.describe('STORY-051 AC5 the card on the web', () => {
  test.beforeEach(async () => { requireEnv(); });

  test('STORY-051 AC5 with a family, the owner opens a card in two clicks, the button then the person, and the web keeps no card in localStorage, sessionStorage, IndexedDB or Cache Storage (R8)', async ({ page }) => {
    const fam = await seedFamily(db(), ['member']);
    const member = fam.members.member!; await seedCard(member.profileId);
    await signInAs(page, 'owner');
    let clicks = 0;
    await page.getByTestId('home-emergency').click(); clicks += 1;
    await expect(page.getByTestId('ec-whose')).toBeVisible();
    await page.getByTestId(`ec-person-${member.profileId}`).click(); clicks += 1;
    await expect(page.getByTestId('ec-card')).toBeVisible();
    await expect(page.getByTestId('ec-card')).toHaveAttribute('data-entry', 'list');
    expect(clicks).toBe(2);
    await expect(page.getByTestId('ec-call')).toHaveAttribute('href', 'tel:+917000011223');
    await expect(page.getByTestId('ec-contact-phone')).toContainText('70000 11223');
    const kept = await browserStorage(page);
    for (const s of SECRETS) expect(kept, s).not.toContain(s);
    const workers = await page.evaluate(async () => (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0);
    expect(workers).toBe(0);
  });

  test('STORY-051 AC1 a family of one: the first click opens the card itself, with entry "direct", and no list is drawn', async ({ page }) => {
    const fam = await seedFamily(db(), []);
    await seedCard(fam.owner.profileId);
    await signInAs(page, 'owner');
    await page.getByTestId('home-emergency').click();
    await expect(page.getByTestId('ec-card')).toHaveAttribute('data-entry', 'direct');
    await expect(page.getByTestId('ec-whose')).toHaveCount(0);
  });

  test('STORY-051 AC5 offline, a new visit cannot show the card: the page says the web needs a connection and holds no card text', async ({ page, context }) => {
    const fam = await seedFamily(db(), []);
    await seedCard(fam.owner.profileId);
    await signInAs(page, 'owner');
    await page.getByTestId('home-emergency').click();
    await expect(page.getByTestId('ec-card')).toBeVisible();
    // the card already on screen stays in memory; a NEW visit offline cannot show it. No reload: offline Chromium answers a reload with its own error page, and a service worker is not allowed (ADR-006 item 8).
    await context.setOffline(true);
    await expect(page.getByTestId('ec-card')).toBeVisible();
    await page.goBack();
    await page.getByTestId('home-emergency').click();
    await expect(page.getByTestId('ec-offline-web')).toBeVisible();
    await expect(page.getByTestId('ec-call')).toHaveCount(0);
    const body = await page.locator('body').innerText();
    for (const s of SECRETS) expect(body).not.toContain(s);
  });
});
