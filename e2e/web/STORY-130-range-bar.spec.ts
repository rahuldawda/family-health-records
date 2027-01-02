// STORY-130 in the browser (OD-059, tokens.md 4.3): the bar on Home and in a report says where in the range a value is and how far outside. Synthetic people and made-up numbers only.
import { expect, test, type Page } from '@playwright/test';
import { RANGE_LINE_SIZES } from '../../packages/core/src/insights/range-line.ts';
import { NS, trendDataSql, trendId, type SeedValue } from '../support/seed-trends-data.ts';
import { db, expectNoAxeViolations, requireEnv } from './support/app.ts';
import { seedFamily, signInAs } from './support/family.ts';
import { expectNothingCut, largeText } from './support/layout-c.ts';
import { chooseLookSql } from './support/look.ts';

test.beforeEach(() => { requireEnv(); });
test.setTimeout(90_000);

const DATE = '2026-12-12';
type Where = { side: 'inside' | 'above' | 'below'; /** inside: the share of the range; outside: how many range widths out. */ share: number; arrow?: true };
/** [marker, value, unit, range text, low, high, where the mark must stand] */
const ROWS: Array<[string, string, string, string, number | null, number | null, Where]> = [
  ['GLU_FASTING', '73', 'mg/dL', '70 - 100', 70, 100, { side: 'inside', share: 0.1 }],
  ['HGB', '15', 'g/dL', '13 - 17', 13, 17, { side: 'inside', share: 0.5 }],
  ['CREAT', '1.24', 'mg/dL', '0.7 - 1.3', 0.7, 1.3, { side: 'inside', share: 0.9 }],
  ['HDL_C', '60', 'mg/dL', '> 40', 40, null, { side: 'inside', share: 0.25 }],
  ['CHOL_TOTAL', '204', 'mg/dL', '< 200', null, 200, { side: 'above', share: 0.02 }],
  ['LDL_C', '142', 'mg/dL', '< 100', null, 100, { side: 'above', share: 0.42 }],
  ['TSH', '9.6', 'uIU/mL', '0.27 - 4.20', 0.27, 4.2, { side: 'above', share: 1, arrow: true }],
  ['VITD_25OH', '24', 'ng/mL', '30 - 100', 30, 100, { side: 'below', share: 6 / 70 }],
];
const values: SeedValue[] = ROWS.map(([marker, text, unit, refText, low, high]) =>
  ({ key: marker, doc: 'A', marker, original: text, unitOriginal: unit, norm: Number(text), unitNorm: unit, refText, low, high, flag: null, date: DATE, status: 'confirmed' }));

async function home(page: Page, look: 'standard' | 'calm') {
  const fam = await seedFamily(db());
  await db().exec(trendDataSql({ docs: [{ key: 'A', date: DATE, lab: 'Sample Path Labs' }], values }, { profile: fam.owner.profileId, uploader: fam.owner.userId, ns: NS.main }));
  await db().exec(chooseLookSql(fam.owner.userId, look));
  await signInAs(page, 'owner');
  await expect(page.getByTestId('summary-latest')).toBeVisible();
  for (const id of ['summary-out-more', 'summary-latest-more']) if (await page.getByTestId(id).count()) await page.getByTestId(id).click();
}
/** Where the mark is drawn against the band, measured in the page: the shapes themselves, without their lines (the browser's box of a drawn shape has the line in it, and more at a corner). */
const measured = (page: Page, id: string) => page.evaluate((id) => {
  const part = (name: string) => { const e = document.querySelector<SVGGraphicsElement>(`[data-testid="${id}${name}"]`)!; const b = e.getBBox(); return { x: b.x, width: b.width }; };
  const svg = document.querySelector(`[data-testid="${id}"]`)!;
  return { bar: svg.getBoundingClientRect().width, height: Number(svg.getAttribute('height')), band: part('-segment'), mark: part('-marker'), arrow: document.querySelectorAll(`[data-testid="${id}-beyond"]`).length };
}, id);

for (const [look, width] of [['standard', 390], ['standard', 1280], ['calm', 390]] as const) {
  test(`STORY-130 Home, ${look} at ${width}: each mark stands at its value's place, far out has a double arrow, and the explanation is there once (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await home(page, look);
    for (const [marker, , , , low, high, want] of ROWS) {
      const m = await measured(page, `summary-rangeline-${marker}`);
      const size = Object.values(RANGE_LINE_SIZES).find((o) => o.height === m.height)!;
      const centre = m.mark.x + m.mark.width / 2;
      const travel = m.band.width - size.inside;
      if (want.side === 'inside') expect(Math.abs((centre - m.band.x - size.inside / 2) / travel - want.share), marker).toBeLessThan(0.06);
      else {
        // from the edge of the band, past the gap, one width of the range for each range width out
        const out = (want.side === 'above' ? centre - (m.band.x + m.band.width) : m.band.x - centre) - size.outside / 2;
        expect(out, `${marker} stands clear of the band`).toBeGreaterThan(0);
        expect(Math.abs((out - size.gap) / travel - want.share), marker).toBeLessThan(0.06);
      }
      expect(m.arrow, marker).toBe(want.arrow ? 1 : 0);
      expect(m.mark.x, marker).toBeGreaterThanOrEqual(-1);
      expect(m.mark.x + m.mark.width, marker).toBeLessThanOrEqual(m.bar + 1);
      // Calm has the limits under the bar; in Standard the range stands beside it in words, or as the two limits (STORY-133)
      if (look === 'calm') for (const [side, n] of [['low', low], ['high', high]] as const) {
        const limit = page.getByTestId(`summary-rangeline-${marker}-limit-${side}`);
        if (n === null) await expect(limit).toHaveCount(0); else await expect(limit).toHaveText(String(n));
      }
    }
    // what a bar means: a line in Calm, behind "?" in Standard
    await expect(page.getByTestId('summary-bar-note')).toHaveCount(look === 'calm' ? 1 : 0);
    if (look === 'calm') await expect(page.getByTestId('summary-bar-note')).toContainText('The shaded part is the range on that report.');
    else { await page.getByTestId('about-bars').click(); await expect(page.getByTestId('about-bars-text')).toContainText('The grey part'); }
    await expectNoAxeViolations(page, `home ${look} ${width}`);
  });
}

test('STORY-130 Home at 200% text on 360: nothing is cut, and two limits never touch (web)', async ({ page }) => {
  await home(page, 'standard');
  await largeText(page);
  await expectNothingCut(page, 'home 200%');
  const touching = () => page.locator('.range-line__limits').evaluateAll((all) => all.filter((svg) => {
    const box = svg.getBoundingClientRect();
    const b = [...svg.querySelectorAll('.range-line__limit')].map((x) => x.getBoundingClientRect());
    return b.some((r) => r.left < box.left - 1 || r.right > box.right + 1) || (b.length === 2 && b[1]!.left - b[0]!.right < 2);
  }).length);
  await expect.poll(touching).toBe(0);
});

for (const width of [390, 900, 1280] as const) {
  test(`STORY-130 a report at ${width}: every value has its bar, the page does not scroll sideways, and the page does not explain it again (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await home(page, 'standard');
    await page.goto(`/reports/${trendId('d', NS.main * 1000 + 1)}`);
    await expect(page.getByTestId('report-values')).toBeVisible();
    await expect(page.locator('[data-testid^="report-value-rangeline-"][data-testid$="-marker"]')).toHaveCount(ROWS.length);
    if (width === 1280) expect((await page.locator('.range-line--table .range-line__bar').first().boundingBox())!.height).toBe(18);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('report-values-bar-note')).toHaveCount(0);
  });
}
