// STORY-130 in the browser (OD-059, tokens.md 4.3): the bar on Home and in a report says where in the range a value is and how far outside. Synthetic people and made-up numbers only.
import { expect, test, type Page } from '@playwright/test';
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
/** Where the mark is drawn against the band, measured in the page. */
async function measured(page: Page, id: string) {
  const box = async (part: string) => (await page.getByTestId(`${id}${part}`).boundingBox())!;
  const [bar, band, mark] = [await box(''), await box('-segment'), await box('-marker')];
  return { bar, band, mark, x: mark.x + mark.width / 2, arrow: await page.getByTestId(`${id}-beyond`).count() };
}

for (const [look, width] of [['standard', 390], ['standard', 1280], ['calm', 390]] as const) {
  test(`STORY-130 Home, ${look} at ${width}: each mark stands at its value's place, far out has a double arrow, and the explanation is there once (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await home(page, look);
    for (const [marker, , , , low, high, want] of ROWS) {
      const m = await measured(page, `summary-rangeline-${marker}`);
      const inner = m.band.width - m.mark.width;
      const inside = (m.x - m.mark.width / 2 - m.band.x) / (high === null ? inner / 2 : inner);
      const clear = want.side === 'above' ? m.mark.x - (m.band.x + m.band.width) : m.band.x - (m.mark.x + m.mark.width);
      const travel = m.band.width - (look === 'calm' ? 8 : 6);
      if (want.side === 'inside') expect(Math.abs(inside - want.share), marker).toBeLessThan(0.02);
      else {
        expect(clear, `${marker} stands clear of the band`).toBeGreaterThan(0);
        expect(Math.abs(clear / travel - want.share), marker).toBeLessThan(0.06);
      }
      expect(m.arrow, marker).toBe(want.arrow ? 1 : 0);
      expect(m.mark.x, marker).toBeGreaterThanOrEqual(m.bar.x - 1);
      expect(m.mark.x + m.mark.width, marker).toBeLessThanOrEqual(m.bar.x + m.bar.width + 1);
      for (const [side, n] of [['low', low], ['high', high]] as const) {
        const limit = page.getByTestId(`summary-rangeline-${marker}-limit-${side}`);
        if (n === null) await expect(limit).toHaveCount(0); else await expect(limit).toHaveText(String(n));
      }
    }
    await expect(page.getByTestId('summary-bar-note')).toHaveCount(1);
    await expect(page.getByTestId('summary-bar-note')).toContainText('The shaded part is the range on that report.');
    await expectNoAxeViolations(page, `home ${look} ${width}`);
  });
}

test('STORY-130 Home at 200% text on 360: nothing is cut, and two limits never touch (web)', async ({ page }) => {
  await home(page, 'standard');
  await largeText(page);
  await expectNothingCut(page, 'home 200%');
  const touching = () => page.locator('.range-line__limits').evaluateAll((all) => all.filter((svg) => {
    const box = svg.getBoundingClientRect();
    const b = [...svg.querySelectorAll('text')].map((x) => x.getBoundingClientRect());
    return b.some((r) => r.left < box.left - 1 || r.right > box.right + 1) || (b.length === 2 && b[1]!.left - b[0]!.right < 2);
  }).length);
  await expect.poll(touching).toBe(0);
});

for (const width of [390, 900, 1280] as const) {
  test(`STORY-130 a report at ${width}: every value has its bar, the page does not scroll sideways, and the explanation is there once (web)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await home(page, 'standard');
    await page.goto(`/reports/${trendId('d', NS.main * 1000 + 1)}`);
    await expect(page.getByTestId('report-values')).toBeVisible();
    await expect(page.locator('[data-testid^="report-value-rangeline-"][data-testid$="-marker"]')).toHaveCount(ROWS.length);
    if (width === 1280) expect((await page.locator('.range-line--table .range-line__bar').first().boundingBox())!.height).toBe(18);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    await expect(page.getByTestId('report-values-bar-note')).toHaveCount(1);
  });
}
