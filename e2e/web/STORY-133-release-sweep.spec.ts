// OD-069 (docs/design/DESIGN_EXPECTATIONS.md, steps 6 and 7) with STORY-133 (web): the release check of the look, over every page of the app and every width the owner's text names. It looks for what a page-by-page spec misses:
// something cut off, hidden under something else or wider than the window, with long names and large numbers; an error in the console; a request that failed; a control whose focus can't be seen; a page with nothing on it.
// A machine can't say whether a page looks right: with FHR_PICTURES=<folder> the same walk saves a picture of every page at every width, for the design manager's comparison of before and after. Made-up people only.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { db, expectNoAxeViolations, inviteUrl, requireEnv } from './support/app.ts';
import { newInviteFor, seedFamily, signInAs } from './support/family.ts';
import { docOf, idOf, seedReviewWorld } from './support/review.ts';
import { resize } from './support/viewport.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(360_000);

const WIDTHS = [1440, 1280, 1024, 768, 390, 320] as const;
const LONG = { owner: 'Ananya Venkataraghavan Krishnamurthy', member: 'Thiruvenkatanathan Subramaniapillai', family: 'Krishnamurthy and Subramaniapillai of Thiruvananthapuram', lab: 'Example Institute of Laboratory Medicine, Diagnostics and Imaging, Thiruvananthapuram', doctor: 'Dr. Example Venkatasubramanian Ramachandran' };
const PICTURES = process.env.FHR_PICTURES;

/** The family with long names, one report that is a real file, values that wait, were checked or were read clearly, and a large number. */
async function longWorld(calm = false) {
  const w = await seedReviewWorld(db(), { calm });
  const member = w.fam.members.member!;
  await db().exec(`
    update public.groups set name = '${LONG.family}';
    update public.profiles set full_name = '${LONG.owner}' where id = '${w.fam.owner.profileId}';
    update public.profiles set full_name = '${LONG.member}' where id = '${member.profileId}';
    update public.documents set lab_or_hospital = '${LONG.lab}', doctor = '${LONG.doctor}';
    update public.documents set doc_date = '2026-06-14' where id = '${docOf(w, 'C')}';
    update public.lab_values set value_original = '1234567', value_normalised = 1234567, ref_low = 150000, ref_high = 410000, ref_range_text = '150000 - 410000', flag = 'H', taken_on = '2026-06-14', verification_status = 'confirmed', verified_by = '${w.fam.owner.userId}', verified_at = now() where id = '${idOf(w, 'NOBOX')}';
    insert into public.emergency_cards (profile_id, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at)
      values ('${w.fam.owner.profileId}', 'AB-', array['Ibuprofen and other painkillers of the same kind', 'Iodine contrast, used for a CT scan', 'Peanuts'], array['Type 2 diabetes'], array['Example medicine with a long name 1000 mg, twice a day'], '${LONG.member}', 'Sister-in-law', '+91 70000 11223', now());`);
  const a = docOf(w, 'A'); const me = w.fam.owner.profileId;
  return [
    '/', '/reports', `/reports/${a}`, `/reports/${a}/page/2?row=${idOf(w, 'GLU')}`, `/reports/${a}/add-value`, '/trends', 'one test', '/values-to-check', `/values-to-check/report/${a}`, `/values-to-check/${idOf(w, 'LDL')}`,
    '/family', `/family/person/${member.profileId}`, '/family/add', '/family/roles', '/family/transfer', '/family/invite', '/family/invites', '/family/leave', '/family/requests', '/activity', '/emergency', `/emergency/${me}`,
    '/settings', '/settings/look', '/settings/privacy', '/settings/privacy/download', '/settings/privacy/export-family', '/settings/privacy/delete', '/settings/about', '/privacy',
  ];
}
/** The name of a page without its ids, for messages and file names. */
const named = (path: string) => (path === '/' ? 'home' : path.replace(/[?#].*/, '').replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id').replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-'));

/** Goes to a page and waits until it stands: a title, and nothing that still loads. */
async function go(page: Page, path: string): Promise<void> {
  if (path.startsWith('one test')) {
    await page.goto('/trends'); if (path.endsWith('Calm')) await page.getByTestId('trends-more').click();
    await page.locator('[data-testid^="trends-row-"]:is(a, button)').first().click(); await expect(page.getByTestId('trend-title')).toBeVisible();
  } else await page.goto(path);
  await expect(page.locator('h1').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expect(page.locator('[data-testid$="-loading"]:visible')).toHaveCount(0, { timeout: 45_000 });
}

/** What is wrong with the boxes of a page: wider than the window, cut off, or one control over another. Test ids and tag names only, no text of the page. */
const faults = (page: Page): Promise<string[]> => page.evaluate(() => {
  const out: string[] = []; const wide = document.documentElement.clientWidth;
  const name = (e: Element) => e.closest('[data-testid]')?.getAttribute('data-testid') ?? `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').split(' ')[0]}`;
  const seen = (e: Element) => { if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.closest('.visually-hidden, [aria-hidden="true"], [inert]')) return false; const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && r.right > 0; }; // wholly left of the window: a link that comes with the focus
  /** A box that scrolls sideways by itself keeps what is wider than the window. */
  const scrolls = (e: Element) => { for (let p = e.parentElement; p; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth + 1) return true; return false; };
  /** What is fixed or sticky lies over the page on purpose: compared only with what lies in the same layer. */
  const layer = (e: Element) => { for (let p: Element | null = e; p; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return p; return null; };
  if (document.documentElement.scrollWidth > wide) out.push(`the page is ${document.documentElement.scrollWidth - wide} px wider than the window`);
  const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="option"], [role="radio"], [role="tab"]')].filter(seen);
  for (const e of controls) { const r = e.getBoundingClientRect(); if ((r.left < -1 || r.right > wide + 1) && !scrolls(e)) out.push(`${name(e)} reaches out of the window`); }
  for (const e of document.querySelectorAll('body *')) {
    if (e.closest('[data-testid="account-open"]')) continue; // two lines on purpose: a press on it gives the whole name (STORY-121 AC4)
    if (e.closest('svg') || ![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim()) || !seen(e)) continue;
    const c = getComputedStyle(e);
    if (c.display !== 'inline' && /hidden|clip/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push(`${name(e)} is cut at the side`);
    if (c.display !== 'inline' && /hidden|clip/.test(c.overflowY) && e.scrollHeight > e.clientHeight + 2) out.push(`${name(e)} is cut at the bottom`);
    const words = document.createRange(); words.selectNodeContents(e); const r = words.getBoundingClientRect();
    // words that stand wholly left of the window are read, not seen ("Back" behind its arrow)
    if (r.width > 0 && r.right > 0 && (r.left < -1 || r.right > wide + 1) && !scrolls(e)) out.push(`the words of ${name(e)} reach out of the window`);
  }
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const a = controls[i]!; const b = controls[j]!;
    if (a.contains(b) || b.contains(a) || layer(a) !== layer(b)) continue;
    const x = a.getBoundingClientRect(); const y = b.getBoundingClientRect();
    if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 3 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) out.push(`${name(a)} and ${name(b)} lie over each other`);
  }
  return [...new Set(out)];
});

/** Errors in the console, errors of the page's own code, and requests to our own servers that failed. A request that the next page cut short is no failure. Addresses without ids or questions. */
function watchTrouble(page: Page): () => string[] {
  const seen: string[] = []; const plain = (u: string) => `${new URL(u).pathname}`.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id');
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') seen.push(`console ${m.type()} at ${m.location().url ? plain(m.location().url) : 'the page'}`); });
  page.on('pageerror', (e) => seen.push(`error in the page: ${e.name}`));
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED|NS_BINDING_ABORTED|cancel/i.test(r.failure()?.errorText ?? '')) seen.push(`failed: ${r.method()} ${plain(r.url())}`); });
  page.on('response', (r) => { if (r.status() >= 400) seen.push(`${r.status()}: ${r.request().method()} ${plain(r.url())}`); });
  return () => seen.splice(0);
}

/** Opens each page once and measures it at each width. `mark` tells the pictures of two walks apart. */
async function walk(page: Page, paths: readonly string[], widths: readonly number[], mark = ''): Promise<string[]> {
  const found: string[] = [];
  if (PICTURES) mkdirSync(PICTURES, { recursive: true });
  for (const path of paths) {
    await page.setViewportSize({ width: widths[0]!, height: 900 });
    await go(page, path);
    for (const width of widths) {
      await resize(page, { width, height: width < 768 ? 800 : 900 });
      await page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
      await expect(page.locator('[data-testid$="-loading"]:visible')).toHaveCount(0, { timeout: 45_000 });
      for (const f of await faults(page)) found.push(`${named(path)} at ${width}: ${f}`);
      if (PICTURES) await page.screenshot({ path: join(PICTURES, `${mark}${named(path)}-${width}.png`), fullPage: true });
    }
  }
  return found;
}

test('STORY-133 OD-069 every page at 1440, 1280, 1024, 768, 390 and 320 px with long names and large numbers: nothing is cut, nothing lies over something else, nothing is wider than the window (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'boxes are measured in one browser; each page has its own spec in all three');
  const paths = await longWorld();
  await page.setViewportSize({ width: 1440, height: 900 });
  await signInAs(page, 'owner');
  await expect(page.getByTestId('summary-card-PLT'), 'the large number is on Home').toContainText('12,34,567');
  expect(await walk(page, paths, WIDTHS)).toEqual([]);
});

test('STORY-133 OD-069 Calm at 1280, 768, 390 and 320 px with the same names and numbers (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'boxes are measured in one browser; each page has its own spec in all three');
  const paths = (await longWorld(true)).filter((p) => !/^\/(activity|family)/.test(p)); // Calm has no way to Activity and Family
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInAs(page, 'owner');
  expect(await walk(page, paths.map((p) => (p === 'one test' ? 'one test in Calm' : p)), [1280, 768, 390, 320], 'calm-')).toEqual([]);
});

test('STORY-133 OD-069 the pages before signing in, with the invite of a family with a long name: the same widths, and no error (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'boxes are measured in one browser; each page has its own spec in all three');
  const fam = await seedFamily(db(), []);
  await db().exec(`update public.groups set name = '${LONG.family}'; update public.profiles set full_name = '${LONG.owner}' where id = '${fam.owner.profileId}';`);
  const trouble = watchTrouble(page);
  const found = await walk(page, ['/', '/privacy', '/delete-account', inviteUrl(await newInviteFor(db(), fam))], WIDTHS, 'out-');
  await expect(page.getByTestId('invite-join')).toBeVisible();
  expect([...found, ...trouble()]).toEqual([]);
});

test('STORY-133 OD-069 every page of a full family: no error or warning in the console, and no request that fails (web)', async ({ page }) => {
  const paths = await longWorld();
  const trouble = watchTrouble(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  const found = trouble().map((x) => `sign-in: ${x}`);
  for (const path of paths) { await go(page, path); found.push(...trouble().map((x) => `${named(path)}: ${x}`)); }
  expect(found).toEqual([]);
});

test('STORY-133 OD-069 a family of one with no reports: every page says something, has its boxes in order on a laptop, a tablet and a phone, and no error (web)', async ({ page }) => {
  await seedFamily(db(), []);
  const trouble = watchTrouble(page);
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  const found: string[] = [];
  for (const path of ['/', '/reports', '/trends', '/values-to-check', '/family', '/family/invites', '/family/requests', '/activity', '/emergency', '/settings']) {
    await go(page, path);
    for (const width of [1280, 768, 390]) {
      await resize(page, { width, height: 800 });
      // under the title, and before the disclaimer that ends every page
      const words = await page.evaluate(() => { const main = (document.querySelector('main') ?? document.body).cloneNode(true) as HTMLElement; main.querySelectorAll('h1, [data-testid="disclaimer-footer"], .visually-hidden').forEach((e) => e.remove()); return main.textContent!.trim().length; });
      if (words < 5) found.push(`${named(path)} at ${width}: nothing under the title`);
      for (const f of await faults(page)) found.push(`${named(path)} at ${width}: ${f}`);
    }
    await resize(page, { width: 1280, height: 800 });
    found.push(...trouble().map((x) => `${named(path)}: ${x}`));
  }
  expect(found).toEqual([]);
});

test('STORY-133 OD-069 with the keyboard only, every stop of every main page can be seen: a ring or an edge, inside the window and under nothing, on a laptop and on a phone (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the order of Tab differs by browser; the rules for the ring are the same');
  const paths = (await longWorld()).filter((p) => !/\/(page|invites|about|export-family|download|look)|^\/privacy/.test(p));
  await page.setViewportSize({ width: 1280, height: 800 });
  await signInAs(page, 'owner');
  const found: string[] = [];
  for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 800 }]) for (const path of paths) {
    await page.setViewportSize(size);
    await go(page, path);
    const stops = new Set<string>();
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      const at = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement | null; if (!e || e === document.body) return null;
        const all = [...document.querySelectorAll('*')]; const key = String(all.indexOf(e));
        const id = e.closest('[data-testid]')?.getAttribute('data-testid') ?? e.tagName.toLowerCase();
        const ring = (x: Element | null) => { if (!x) return false; const c = getComputedStyle(x); return (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) >= 1) || /\binset\b.*[2-9]px|0px 0px 0px [2-9]/.test(c.boxShadow); };
        // a hidden box or dot shows its focus on the label or the picture beside it
        const shown = ring(e) || ring(e.closest('label')) || ring(e.nextElementSibling) || ring(e.parentElement);
        const r = e.getBoundingClientRect(); const x = Math.min(Math.max(r.left + r.width / 2, 0), innerWidth - 1); const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 0), innerHeight - 1);
        const top = document.elementFromPoint(x, y);
        const free = top === null || e.contains(top) || top.contains(e) || e.closest('label')?.contains(top) === true;
        const inside = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
        return { key, id, shown, free, inside };
      });
      if (at === null || stops.has(at.key)) break;
      stops.add(at.key);
      if (!at.shown) found.push(`${named(path)} at ${size.width}: no ring on ${at.id}`);
      if (!at.inside) found.push(`${named(path)} at ${size.width}: ${at.id} has the focus outside the window`);
      else if (!at.free) found.push(`${named(path)} at ${size.width}: ${at.id} has the focus under something else`);
    }
    if (stops.size < 2) found.push(`${named(path)} at ${size.width}: Tab reaches ${stops.size} control`);
  }
  expect([...new Set(found)]).toEqual([]);
});

test('STORY-133 OD-069 axe on every page on a tablet (1024 px), light and dark, with long names (Chromium only)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the other specs run axe in all three browsers');
  const paths = await longWorld();
  await page.setViewportSize({ width: 1024, height: 768 });
  await signInAs(page, 'owner');
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const path of paths) { await go(page, path); await expectNoAxeViolations(page, `${named(path)} at 1024, ${scheme}`); }
  }
});
