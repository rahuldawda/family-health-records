// STORY-058 and STORY-062 UI on the web (web-qa): the Family list (FS-2) as each of the four roles sees it, in the browser and against real server data.
// Own row first with "(you)"; the chip "Has a sign-in" or "No phone"; no consent chip ever (A1); "Only you are here so far"; the owner rows for the owner only;
// "Add a person" for the owner and caregivers only; "Leave the family" for everyone but the owner. A control the role may not use is absent, not greyed.
// Synthetic people only. Needs local Supabase and the stand-in.
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { CHILD_DOB, OLD_DOB, WHO, addChild, addManagedAdult, openFamily, personRow, seedFamily, signInAs, type Family, type Role } from './support/family.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['caregiver', 'member', 'viewer']); });

const MATRIX: Record<Role, { present: string[]; absent: string[] }> = {
  owner: { present: ['family-invite', 'family-roles', 'family-requests', 'family-add'], absent: ['family-leave'] },
  caregiver: { present: ['family-add', 'family-leave'], absent: ['family-invite', 'family-roles', 'family-requests'] },
  member: { present: ['family-leave'], absent: ['family-invite', 'family-roles', 'family-requests', 'family-add'] },
  viewer: { present: ['family-leave'], absent: ['family-invite', 'family-roles', 'family-requests', 'family-add'] },
};

for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
  test.describe(`STORY-058 Family list as the ${role} (web)`, () => {
    test(`STORY-062 STORY-058 the ${role} sees exactly their controls (hidden, not greyed), their own row first, and the people the server returned`, async ({ page }) => {
      await addManagedAdult(db(), fam, { name: 'Zed Elder', dob: OLD_DOB, relationship: 'grandparent' });
      await addChild(db(), fam, { name: 'Kiran Kid', dob: CHILD_DOB(), by: 'owner' });
      await signInAs(page, role);
      await openFamily(page);
      for (const id of MATRIX[role].present) await expect(page.getByTestId(id), `${role} sees ${id}`).toBeVisible();
      for (const id of MATRIX[role].absent) await expect(page.getByTestId(id), `${role} must not have ${id}`).toHaveCount(0);
      if (role === 'owner') await expect(page.getByTestId('family-requests')).toHaveText(/^Leave requests\s*\d*\s*$/);
      // your own row is first, marked "(you)", with a sign-in; managed people are "No phone"; every role sees every approved person
      const rows = page.locator('[data-testid^="family-person-"]');
      await expect(rows.first()).toContainText(WHO[role].name);
      await expect(rows.first()).toContainText('(you)');
      await expect(rows.first()).toContainText('Has a sign-in');
      await expect(page.getByText('(you)')).toHaveCount(1);
      for (const other of (['owner', 'caregiver', 'member', 'viewer'] as const).filter((r) => r !== role)) {
        await expect(personRow(page, WHO[other].name), `${role} sees ${other}`).toContainText('Has a sign-in');
      }
      await expect(personRow(page, 'Zed Elder')).toContainText('No phone');
      await expect(personRow(page, 'Kiran Kid')).toContainText('No phone');
      // each row has a name and an age; no consent chip exists in any state (A1)
      for (const name of [WHO.owner.name, 'Zed Elder', 'Kiran Kid']) {
        const text = (await personRow(page, name).innerText()).replace(/\s+/g, ' ');
        expect(text, `row of ${name} shows an age`).toMatch(/\b\d{1,3}\b/);
      }
      await expect(page.getByText(/consent not recorded|no consent/i)).toHaveCount(0);
      await expect(page.locator('[data-testid^="family-waiting-"]')).toHaveCount(0);
      await expect(page.getByTestId('family-empty')).toHaveCount(0);
    });
  });
}

test('STORY-058 the empty Family list: with only the owner it says "Only you are here so far" and offers "Add a person"', async ({ page }) => {
  fam = await seedFamily(db(), []);
  await signInAs(page, 'owner');
  await openFamily(page);
  await expect(page.getByTestId('family-empty')).toHaveText('Only you are here so far');
  await expect(page.getByTestId('family-add')).toBeVisible();
  await expect(page.locator('[data-testid^="family-person-"]')).toHaveCount(1);
});

test('STORY-058 a person waiting for approval is in the list only for its creator and the owner (the list shows what the server returned)', async ({ page, browser, baseURL }) => {
  await addChild(db(), fam, { name: 'Waiting Kid', dob: CHILD_DOB(), by: 'caregiver', approved: false });
  const seen: Record<string, number> = {};
  for (const role of ['owner', 'caregiver', 'member', 'viewer'] as const) {
    const p = role === 'owner' ? page : await (await browser.newContext(baseURL ? { baseURL } : {})).newPage();
    await signInAs(p, role);
    await openFamily(p);
    seen[role] = await p.getByText('Waiting Kid').count();
    if (role !== 'owner') await p.context().close();
  }
  expect(seen).toEqual({ owner: 1, caregiver: 1, member: 0, viewer: 0 });
});
