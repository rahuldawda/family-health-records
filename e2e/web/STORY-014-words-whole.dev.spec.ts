// STORY-014 and STORY-114 (developer test, design section 148): at 200% text a marker name and a unit stay whole on "Check this value" and in the correction sheet. 200% text is the root font size at 200%.
// Synthetic people only.
import { readFileSync } from 'node:fs';
import { correctButton } from './support/new-look.ts';
import { expect, test, type Page } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { openValue, seedReviewWorld, T } from './support/review.ts';
import { ROWS } from '../support/seed-review-data.ts';
import { pageAnswered } from './support/viewport.ts';

test.beforeEach(async () => { requireEnv(); });
const names = (JSON.parse(readFileSync(new URL('../../packages/core/src/markers/dictionary-v0.json', import.meta.url), 'utf8')) as { entries: { name: string }[] }).entries.map((e) => e.name);

/** Every word of `root` that is drawn on two lines, with where it is. A word split at a hyphen or a slash of its own is not one. */
const split = (page: Page, root: string) => page.evaluate((sel) => {
  const out: string[] = [];
  const top = document.querySelector(sel);
  if (!top) return [`nothing matches ${sel}`];
  const walk = document.createTreeWalker(top, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text; const el = n.parentElement!;
    if (!el.checkVisibility() || el.closest('svg, thead, .visually-hidden, option')) continue;
    for (const m of n.data.matchAll(/[^\s\-/]+/g)) {
      const r = document.createRange(); r.setStart(n, m.index!); r.setEnd(n, m.index! + m[0].length);
      const tops = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
      if (tops.length && Math.max(...tops) - Math.min(...tops) > 4) out.push(`${m[0]} <${el.tagName.toLowerCase()} class="${el.className}">`);
    }
  }
  return out;
}, root);
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** The font size in px. */
const size = (page: Page, testId: string) => page.getByTestId(testId).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));

for (const calm of [false, true]) for (const width of [320, 360]) {
  test(`STORY-014 STORY-114 ${calm ? 'Calm' : 'Standard'} at ${width} px and 200% text: names and units are whole (web)`, async ({ page }) => {
    test.setTimeout(120_000);
    const w = await seedReviewWorld(db(), { calm, rows: ROWS.map((r) => (r.key === 'TG' ? { ...r, status: 'pending' as const } : r)) });
    await page.setViewportSize({ width, height: 740 });
    await signInAs(page, 'owner');
    const large = () => page.evaluate(() => { document.documentElement.style.fontSize = '200%'; }).then(() => pageAnswered(page));
    const whole = async (root: string, at: string) => {
      await expect.soft.poll(() => split(page, root), { message: at, timeout: 3_000 }).toEqual([]);
      expect.soft(await sideways(page), `${at}: nothing sideways`).toBeLessThanOrEqual(1);
    };
    await openValue(page, w.data.ids.TG!);
    await large();
    await expect(T(page, 'review-read-name')).toHaveText('Triglycerides');
    // Standard keeps the title size (15 px at 100%). Calm: its title size, and its body size in a narrow read block at large text (design, section 152), never under 22 px at 100%.
    expect(await size(page, 'review-read-name')).toBe(calm ? 44 : 30);
    expect(await size(page, 'review-read-unit')).toBe(calm ? 44 : 30);
    await whole('[data-testid="review-read"]', 'Check this value: what was read');
    await whole('main, .calm-main', 'Check this value');
    // STORY-073: a rem container query must follow the text size with the page open, both ways. At 100% the name is bold in Calm; in Standard it is medium at every size (STORY-133), so its size shows it.
    const weight = () => T(page, 'review-read-name').evaluate((e) => getComputedStyle(e).fontWeight);
    await expect.poll(weight).toBe('500');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; }); await pageAnswered(page);
    await expect.poll(weight).toBe(calm ? '700' : '500');
    expect(await size(page, 'review-read-name')).toBe(calm ? 26 : 15);
    await large();
    await expect.poll(weight).toBe('500');
    // every name of the marker dictionary, drawn where this one is: a word is split only when it is wider than the block
    const out = await T(page, 'review-read-name').evaluate((el, list) => {
      const ctx = document.createElement('canvas').getContext('2d')!; const cs = getComputedStyle(el); ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const before = el.textContent; const bad: string[] = []; const wider = new Set<string>();
      for (const name of list) {
        el.textContent = name;
        const node = el.firstChild as Text;
        const broken = (from: number, length: number): boolean => {
          const r = document.createRange(); r.setStart(node, from); r.setEnd(node, from + length);
          const tops = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
          return tops.length > 0 && Math.max(...tops) - Math.min(...tops) > 4;
        };
        // a word with "/" is measured as one: Chromium gives it no place to wrap in. Firefox wraps behind the slash ("(AST/ALT)"), which splits no word, as `split` above says too
        for (const m of name.matchAll(/[^\s-]+/g)) {
          if (!broken(m.index!, m[0].length) || ![...m[0].matchAll(/[^/]+/g)].some((part) => broken(m.index! + part.index!, part[0].length))) continue;
          if (ctx.measureText(m[0]).width <= el.clientWidth) bad.push(`${m[0]} in "${name}"`); else wider.add(m[0]);
        }
      }
      el.textContent = before;
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      return { bad, wider: [...wider], room: el.clientWidth, tg: Math.ceil(ctx.measureText('Triglycerides').width) };
    }, names);
    console.log(`CHECK-NAME ${calm ? 'calm' : 'standard'} ${width}px: room ${out.room}, Triglycerides ${out.tg}, wider than the block: ${out.wider.join(' ') || 'none'}`);
    expect(out.bad, `names with a word that is split although it fits in ${out.room} px`).toEqual([]);
    expect(out.tg).toBeLessThanOrEqual(out.room);
    await T(page, 'review-no').click();
    await expect(page.locator('dialog[open]')).toContainText('Triglycerides');
    await whole('dialog[open]', 'No, change it');
    // the sheet over the report page: a checked value of the same report
    await page.goto(`/reports/${w.data.docs.A.id}`);
    await large();
    await (await correctButton(page, w.data.ids.HDL!)).click();
    await expect(page.locator('dialog[open] h2')).toContainText('cholesterol');
    await whole('dialog[open]', 'the value\'s sheet');
    await T(page, 'value-correct').click();
    await expect(T(page, 'correct-field')).toBeVisible();
    await whole('dialog[open]', 'Correct this value');
  });
}

// the longest marker name a report can show in the sheet's title, over the report page (design, section 152 finding 2)
for (const calm of [false, true]) for (const width of [320, 360]) {
  test(`STORY-114 ${calm ? 'Calm' : 'Standard'} at ${width} px: "Triglycerides" is whole in the value's sheet, at 200% text and back (web)`, async ({ page }) => {
    test.setTimeout(120_000);
    const w = await seedReviewWorld(db(), { calm });
    await page.setViewportSize({ width, height: 740 });
    await signInAs(page, 'owner');
    await page.goto(`/reports/${w.data.docs.A.id}`);
    await (await correctButton(page, w.data.ids.TG!)).click();
    const title = page.locator('dialog[open] h2');
    await expect(title).toHaveText('Triglycerides');
    for (const text of [100, 200, 100]) {
      await page.evaluate((t) => { document.documentElement.style.fontSize = `${t}%`; }, text); await pageAnswered(page);
      // Calm at 200% on a phone: the Calm body size (44 px); otherwise the title size
      const want = calm ? (text === 200 ? 44 : 26) : 24 * text / 100;
      await expect.poll(() => title.evaluate((e) => parseFloat(getComputedStyle(e).fontSize)), { message: `${text}%` }).toBe(want);
      expect(await title.evaluate((e) => getComputedStyle(e).fontWeight), `${text}%`).toBe(!calm ? '400' : text === 200 ? '500' : '700');
      await expect.soft.poll(() => split(page, 'dialog[open]'), { message: `${text}%`, timeout: 3_000 }).toEqual([]);
      expect.soft(await sideways(page), `${text}%: nothing sideways`).toBeLessThanOrEqual(1);
    }
    console.log(`SHEET-TITLE ${calm ? 'calm' : 'standard'} ${width}px`, await title.evaluate((e) => { document.documentElement.style.fontSize = '200%'; const cs = getComputedStyle(e); const c = document.createElement('canvas').getContext('2d')!; c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; return `room ${e.clientWidth}, Triglycerides ${Math.ceil(c.measureText('Triglycerides').width)} at ${cs.fontSize}`; }));
  });
}
