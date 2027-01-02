// STORY-073 on the web: the Calm top bar with the person button (S5-B4) and "Settings" side by side. Found in the S5-A9 design review (22 Dec 2026):
// at 360 x 740 the Settings word was split "Setti" / "ngs" by the page-wide `overflow-wrap: anywhere`. Rule (docs/design/web/calm-mode.md, "Large text"):
// no word is ever split; when the two do not fit, Settings goes under the person button; Settings is 64 px tall (size.target.calm), the person button 56.
// Needs local Supabase, the stand-in and the slice 2 env. Synthetic people only.
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { expectNoHorizontalOverflow, must, seedFamily, signInAs, WHO, type Family } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { pageAnswered } from './support/viewport.ts';

let fam: Family;
test.beforeEach(async () => { requireEnv(); fam = await seedFamily(db(), ['member']); });

/** A long two-word synthetic name, so it cannot sit beside Settings at 360 px. */
const LONG_NAME = 'Lakshmi Narayanan Iyer';

async function calmBar(page: Page, width: number, pct: number, name?: string) {
  const m = must(fam, 'member');
  await db().exec(chooseLookSql(m.userId, 'calm'));
  if (name) await db().exec(`update public.profiles set full_name = '${name}' where id = '${m.profileId}'`);
  await page.setViewportSize({ width, height: 740 });
  await signInAs(page, 'member');
  await expect(page.getByTestId('calm-tab-home')).toBeVisible();
  await expect(page.getByTestId('whose-name')).toHaveText(`${name ?? WHO.member.name} (you)`);
  await page.evaluate((p) => { document.documentElement.style.fontSize = `${p}%`; }, pct); await pageAnswered(page);
}

/** Where the Settings word breaks: every line break must fall next to white space, never inside a word. */
async function settingsLabel(page: Page) {
  return page.getByTestId('settings-open').locator('span').evaluate((span) => {
    const text = span.firstChild as Text;
    const s = text.data;
    const tops: Array<number | null> = [];
    for (let i = 0; i < s.length; i++) {
      const r = document.createRange();
      r.setStart(text, i); r.setEnd(text, i + 1);
      const rect = r.getClientRects()[0];
      tops.push(/\s/.test(s[i]!) || !rect ? null : Math.round(rect.top));
    }
    const midWord: string[] = [];
    let prev = -1;
    for (let i = 0; i < s.length; i++) {
      const t = tops[i];
      if (t === null || t === undefined) continue;
      if (prev >= 0 && t > tops[prev]! + 1 && prev === i - 1) midWord.push(`${s.slice(0, i)} / ${s.slice(i)}`);
      prev = i;
    }
    const all = document.createRange(); all.selectNodeContents(span);
    const lines = new Set(Array.from(all.getClientRects()).filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
    return { text: s, lines, midWord, clipped: span.scrollWidth > span.clientWidth + 1 };
  });
}

async function shoot(page: Page, info: TestInfo, name: string) {
  await page.evaluate(() => window.scrollTo(0, 0));
  const header = await page.locator('header.calm-bar').screenshot({ path: info.outputPath(`${name}-bar.png`) });
  await info.attach(`${name}-bar`, { body: header, contentType: 'image/png' });
  const full = await page.screenshot({ path: info.outputPath(`${name}-page.png`) });
  await info.attach(`${name}-page`, { body: full, contentType: 'image/png' });
}

const CASES: Array<{ width: number; pct: number; name?: string; label: string }> = [
  { width: 360, pct: 100, label: '360 px at 100%' },
  { width: 360, pct: 200, label: '360 px at 200%' },
  { width: 360, pct: 100, name: LONG_NAME, label: '360 px at 100% with a long name' },
  { width: 360, pct: 200, name: LONG_NAME, label: '360 px at 200% with a long name' },
  { width: 320, pct: 200, name: LONG_NAME, label: '320 px at 200% with a long name' },
];

test.describe('STORY-073 the Calm top bar: person button and Settings (web)', () => {
  for (const c of CASES) {
    test(`STORY-073 AC3 ${c.label}: the Settings word is on one line or wraps only between words, nothing is cut off or overlaps, targets keep their size, no sideways scroll`, async ({ page }, info) => {
      await calmBar(page, c.width, c.pct, c.name);
      const settings = page.getByTestId('settings-open');
      const person = page.getByTestId('whose-button');
      await expect(settings).toBeVisible();

      const label = await settingsLabel(page);
      expect(label.midWord, `"${label.text}" is split inside a word`).toEqual([]);
      // English "Settings" is one word, so it is on one line.
      if (!/\s/.test(label.text.trim())) expect(label.lines, `"${label.text}" is on one line`).toBe(1);
      expect(label.clipped, `"${label.text}" is cut off`).toBe(false);

      const s = (await settings.boundingBox())!;
      const p = (await person.boundingBox())!;
      expect(s.height, 'Settings is the Calm 64 px target').toBeGreaterThanOrEqual(63.5);
      expect(s.width, 'Settings is at least 48 px wide').toBeGreaterThanOrEqual(48);
      expect(p.height, 'the person button keeps its 56 px').toBeGreaterThanOrEqual(55.5);
      const overlap = s.x < p.x + p.width - 1 && p.x < s.x + s.width - 1 && s.y < p.y + p.height - 1 && p.y < s.y + s.height - 1;
      expect(overlap, 'Settings and the person button overlap').toBe(false);
      const vw = await page.evaluate(() => document.documentElement.clientWidth);
      for (const [n, b] of [['Settings', s], ['person button', p]] as const) {
        expect(b.x, `${n} starts inside the page`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${n} ends inside the page`).toBeLessThanOrEqual(vw + 0.5);
      }
      // Side by side when both fit, else Settings is under the person button.
      if (s.y >= p.y + p.height - 1) info.annotations.push({ type: 'layout', description: 'stacked' });
      else info.annotations.push({ type: 'layout', description: 'side by side' });
      await expectNoHorizontalOverflow(page, `Calm bar ${c.label}`);
      await shoot(page, info, `calm-bar-${c.width}-${c.pct}${c.name ? '-long' : ''}`);
    });
  }
});
