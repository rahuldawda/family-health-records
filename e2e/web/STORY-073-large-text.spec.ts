// STORY-073 AC3 on the web, large text (docs/design/web/calm-mode.md, "Large text"): the tabs are a pinned bar, a rail or three rows, and no word is ever split.
// Added by the react developer next to qa-lead's STORY-073 spec; it follows the same set-up (local Supabase, the stand-in, slice 2 env).
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { must, seedFamily, signInAs, type Family } from './support/family.ts';
import { pageAnswered } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['member']); });

async function calmAs(page: Page, width: number, height: number, rootPercent = 100) {
  await page.setViewportSize({ width, height });
  await db().exec(`update public.accounts set ui_mode = 'calm' where id = '${must(fam, 'member').userId}';
    do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'ui_mode_chosen_at')
      then update public.accounts set ui_mode_chosen_at = now() where id = '${must(fam, 'member').userId}'; end if; end $$;`);
  await signInAs(page, 'member');
  await expect(page.getByTestId('calm-tab-home')).toBeVisible();
  await page.evaluate((pct) => { document.documentElement.style.fontSize = `${pct}%`; }, rootPercent); await pageAnswered(page);
}

type Mode = 'bar' | 'rail' | 'rows';
async function modeOf(page: Page): Promise<Mode> {
  return page.getByRole('navigation', { name: 'Main' }).evaluate((nav) => {
    const side = nav.closest('.sidebar')!; // STORY-121: on a wide page the navigation stands in the sidebar, which is the pinned box; below that the sidebar has no box
    if (getComputedStyle(side).position === 'sticky' && side.getBoundingClientRect().top === 0 && side.getBoundingClientRect().width < window.innerWidth / 2) return 'rail';
    const cs = getComputedStyle(nav);
    if (cs.position !== 'fixed') return 'rows';
    return nav.getBoundingClientRect().width < window.innerWidth / 2 && nav.getBoundingClientRect().top === 0 ? 'rail' : 'bar';
  });
}

test.describe('STORY-073 AC3 large text (web)', () => {
  const cases: Array<[string, number, number, number, Mode]> = [
    ['320 x 800 at 100% is the bar (exactly 20 rem)', 320, 800, 100, 'bar'],
    ['319 x 800 at 100% is rows', 319, 800, 100, 'rows'],
    ['360 x 481 is the bar', 360, 481, 100, 'bar'],
    ['360 x 479 is rows (shorter than 30 em)', 360, 479, 100, 'rows'],
    ['360 x 800 at 110% is the bar', 360, 800, 110, 'bar'],
    ['360 x 800 at 125% is rows', 360, 800, 125, 'rows'],
    ['768 x 800 at 100% is the rail', 768, 800, 100, 'rail'],
    ['768 x 800 at 200% is the bar, never the rail (24 rem: not under 20, not 48)', 768, 800, 200, 'bar'],
    ['768 x 800 at 300% is rows (16 rem)', 768, 800, 300, 'rows'],
  ];
  for (const [name, w, h, pct, mode] of cases) {
    test(`STORY-073 AC3 ${name}`, async ({ page }) => {
      await calmAs(page, w, h, pct);
      expect(await modeOf(page)).toBe(mode);
      if (mode === 'rail') { // it stays while a long page scrolls
        await page.evaluate(() => { document.querySelector('main')!.style.minHeight = '300vh'; window.scrollTo(0, document.body.scrollHeight); });
        expect(await page.evaluate(() => window.scrollY), 'the page scrolled').toBeGreaterThan(400);
        expect(await modeOf(page)).toBe('rail');
      }
    });
  }

  for (const [w, h] of [[320, 800], [360, 800], [480, 800], [767, 800], [768, 800], [1280, 800]] as const) {
    for (const pct of [100, 150, 200, 300]) {
      test(`STORY-073 AC3 ${w} x ${h} at ${pct}%: every tab word is on one line, none is clipped up to 200%, and the current tab is the only aria-current`, async ({ page }) => {
        await calmAs(page, w, h, pct);
        for (const t of ['home', 'reports', 'trends']) {
          const link = page.getByTestId(`calm-tab-${t}`);
          await expect(link).toBeVisible();
          const info = await link.evaluate((el) => {
            const word = el.querySelector('span:last-of-type')!; // the word; the first span is the icon
            const r = document.createRange();
            r.selectNodeContents(word);
            return { lines: r.getClientRects().length, clipped: word.scrollWidth > word.clientWidth + 1 };
          });
          expect(info.lines, `${t} is on one line`).toBe(1);
          // Supported range (design-manager, 20 Dec 2026): no clipping up to 200%; above that a word stays on one line but may be clipped.
          if (pct <= 200) expect(info.clipped, `${t} is clipped`).toBe(false);
        }
        await expect(page.locator('[aria-current="page"]')).toHaveCount(1);
      });
    }
  }

  test('STORY-073 AC3 in the bar the last line of the page ends above the bar at the end of the scroll; in rows the list is not pinned', async ({ page }) => {
    await calmAs(page, 360, 800, 100);
    expect(await modeOf(page)).toBe('bar');
    // the summary and "Add a report" arrive with later reads and make the page longer: wait for them before scrolling to its end
    await expect(page.getByTestId('summary-loading')).toHaveCount(0);
    await expect(page.getByTestId('add-report')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    const gap = await page.evaluate(() => {
      const bar = document.querySelector('nav')!.getBoundingClientRect().top;
      const main = document.querySelector('main')!;
      const last = main.lastElementChild!.getBoundingClientRect().bottom;
      return bar - last;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }); await pageAnswered(page);
    expect(await modeOf(page)).toBe('rows');
    expect(await page.locator('nav').evaluate((n) => getComputedStyle(n).position)).not.toBe('fixed');
  });

  test('STORY-073 AC3 the tabs come before the content in the page, so Tab goes Settings, Home, Reports, Trends, then the content', async ({ page }) => {
    await calmAs(page, 360, 800, 100);
    const order = await page.evaluate(() => {
      const nodes = ['[data-testid="settings-open"]', 'nav', 'main'].map((q) => document.querySelector(q)!);
      return nodes.map((n, i) => (i === 0 ? 0 : nodes[i - 1]!.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING ? 1 : 0));
    });
    expect(order).toEqual([0, 1, 1]);
  });

  test('STORY-073 W-2 a tab change sets the page title and moves focus to the new h1, without reloading the family data', async ({ page }) => {
    await calmAs(page, 360, 800, 100);
    await page.waitForLoadState('networkidle'); // the first load's reads (family, profiles, account) finish before the counter starts
    let reads = 0;
    let reportsTap = false; // set just before the Reports tap: only then may the person's reports (documents) be read
    page.on('request', (r) => { if (r.url().includes('/rest/v1/') && !(reportsTap && r.url().includes('/rest/v1/documents')) && r.method() === 'GET') reads++; /* the Reports tab reads the person's reports (S5-B9): documents only; any other read still fails this test */ });
    await page.getByTestId('calm-tab-trends').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trends');
    await expect.poll(() => page.title()).toBe('Trends - Family Health Records');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    reportsTap = true;
    await page.getByTestId('calm-tab-reports').click();
    await expect.poll(() => page.title()).toBe('Reports - Family Health Records');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(reads, 'no family read on a tab tap').toBe(0);
  });

  test('STORY-073 the Trends icon is the bar chart: one svg per tab link', async ({ page }) => {
    await calmAs(page, 360, 800, 100);
    for (const t of ['home', 'reports', 'trends']) await expect(page.getByTestId(`calm-tab-${t}`).locator('svg')).toHaveCount(1);
  });
});
