// STORY-073 AC3 (developer test, design Medium on #114): a marker name on a Home summary card wraps between words only, and never pushes the page sideways. Every name in the marker
// dictionary is drawn in a card at 320, 360 and 640 px, at 100% and 200% text, in both looks. A word is split only when it is wider than the card at the size it is drawn.
// Text goes 100%, 200% and back with the page open, because Chromium can keep a stale @container answer.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { db, requireEnv } from './support/app.ts';
import { signInAs } from './support/family.ts';
import { chooseLookSql } from './support/look.ts';
import { seedTrendsWorld } from './support/trends.ts';
import { pageAnswered, resize } from './support/viewport.ts';

const dictionary = JSON.parse(readFileSync(new URL('../../packages/core/src/markers/dictionary-v0.json', import.meta.url), 'utf8')) as { entries: { name: string }[] };
const names = dictionary.entries.map((e) => e.name);
/** The words design saw split; they fit at every size measured, so they must never be split. */
const MUST_FIT = ['cholesterol', 'Potassium', 'Hemoglobin', 'Triglycerides'];

for (const look of ['calm'] as const) { // STORY-133: the cards are Calm's; the names in the rows of Standard are in STORY-073-design-153
  test(`STORY-073 AC3 (${look}) marker names on the summary cards wrap between words only, with no sideways scroll (web)`, async ({ page }) => {
    requireEnv();
    const w = await seedTrendsWorld(db());
    if (look === 'calm') await db().exec(chooseLookSql(w.mainUserId, 'calm'));
    await signInAs(page, 'owner');
    await expect(page.locator('.summary-name').first()).toBeVisible();
    // back to 100% with the page open: an answer kept from 200% would leave the name light
    for (const width of [320, 360, 640]) for (const text of [100, 200, 100]) {
      await resize(page, { width, height: 740 });
      await page.evaluate((t) => { document.documentElement.style.fontSize = `${t}%`; }, text); await pageAnswered(page);
      const out = await page.evaluate(({ list, mustFit }) => {
        const el = document.querySelector<HTMLElement>('.summary-name')!;
        const card = el.closest<HTMLElement>('.summary-card')!;
        const inner = el.closest<HTMLElement>('.summary-card__inner')!;
        const ctx = document.createElement('canvas').getContext('2d')!;
        const bad: string[] = [];
        const wider = new Set<string>();
        for (const name of list) {
          // drawn as the app draws it: a word with "/" is one box (src/Units.tsx)
          el.replaceChildren(...name.split(/(\S*\/\S*)/).map((part, i) => {
            if (i % 2 === 0) return document.createTextNode(part);
            const box = document.createElement('span');
            box.className = 'unit-whole';
            box.textContent = part;
            return box;
          }));
          const cs = getComputedStyle(el);
          ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
          const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          while (walk.nextNode()) {
            const node = walk.currentNode as Text;
            for (const m of node.data.matchAll(/[^\s-]+/g)) {
              const r = document.createRange();
              r.setStart(node, m.index!);
              r.setEnd(node, m.index! + m[0].length);
              const tops = [...r.getClientRects()].filter((b) => b.width > 0).map((b) => b.top);
              if (!tops.length || Math.max(...tops) - Math.min(...tops) <= 4) continue;
              if (mustFit.includes(m[0]) || ctx.measureText(m[0]).width <= inner.clientWidth) bad.push(`split: ${m[0]} in "${name}"`);
              else wider.add(m[0]);
            }
          }
          if (card.scrollWidth > card.clientWidth + 1 || document.documentElement.scrollWidth > window.innerWidth) bad.push(`sideways: "${name}"`);
        }
        const root = parseFloat(getComputedStyle(document.documentElement).fontSize);
        return { bad, wider: [...wider], size: parseFloat(getComputedStyle(el).fontSize) / root, room: inner.clientWidth, weight: getComputedStyle(el).fontWeight };
      }, { list: names, mustFit: MUST_FIT });
      console.log(`CARD-NAMES ${look} ${width}px ${text}%: room ${out.room}, name ${out.size}rem, wider than the card: ${out.wider.join(' ') || 'none'}`);
      expect(out.bad, `${width} px at ${text}%`).toEqual([]);
      // one card a row under 768 px: narrower than 17rem, the name is the lighter weight at the same size (design, section 146)
      expect(out.weight, `weight at ${width} px, ${text}%`).toBe((width - 32) / (16 * text / 100) < 17 ? '500' : '700');
      // 16 px is one rem at 100% text: never below the Calm body size (22 px)
      expect(out.size).toBeGreaterThanOrEqual(22 / 16);
    }
  });
}
