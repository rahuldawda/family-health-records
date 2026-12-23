// STORY-026 (S5-B7 design round, H2 and H3): the table never breaks a word, and the add and More sheets fit the screen. Read from the stylesheet and the table markup; no browser.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/trends/trends.css', import.meta.url), 'utf8');
const rule = (sel: string) => css.split('}').map((b) => b.trim()).filter((b) => b.includes(sel));
const src = readFileSync(new URL('../src/trends/TrendChart.tsx', import.meta.url), 'utf8');

describe('STORY-026 H2 the list view reads at 360 px', () => {
  it('STORY-026 H2 below 48rem (and whenever the table does not fit) a row is a stacked card, and every cell carries its column name', () => {
    const fit = readFileSync(new URL('../src/trends/useTableFit.ts', import.meta.url), 'utf8');
    expect(fit).toContain("matchMedia?.('(max-width: 47.99rem)')");
    expect(fit).toContain('box.scrollWidth > box.clientWidth');
    expect(css).toMatch(/\.trend-table-wrap--cards tr \{/);
    expect(css).toMatch(/\.trend-table-wrap--cards :is\([^)]*tr, td[^)]*\) \{ display: block/);
    expect(css).toMatch(/\.trend-table-wrap--cards td::before \{ content: attr\(data-label\)/);
    for (const k of ['date', 'value', 'unit', 'status', 'range', 'source']) expect(src, k).toContain(`data-label={t('trends.table.${k}')}`);
  });
  it('STORY-026 H2 no word is broken inside a cell: the table rule forbids breaking inside words', () => {
    expect(rule('.trend-table th, .trend-table td').some((b) => /word-break: normal/.test(b))).toBe(true);
    expect(css).not.toMatch(/\.trend-table[^{]*\{[^}]*overflow-wrap: anywhere/);
  });
});

describe('STORY-026 H3 the add and More sheets fit the screen', () => {
  it('STORY-026 H3 the sheet is border-box, so its padding is inside its 100 percent width', () => {
    expect(rule('.trend-add-sheet').some((b) => /box-sizing: border-box/.test(b) && /width: 100%/.test(b))).toBe(true);
  });
});

describe('STORY-026 H1 the chart uses the main column', () => {
  it('STORY-026 H1 the chart is measured from its own column, not a fixed subtraction', () => {
    expect(src).toContain('ref={mainRef}');
    expect(src).toContain('useWidth<HTMLDivElement>(p.width)');
  });
});

describe('STORY-026 N3 the tooltip is readable at 360 px', () => {
  it('STORY-026 N3 the tooltip is as wide as its text, at least 12rem, and never wider than the chart', () => {
    const tip = css.split('}').find((b) => b.includes('.trend-tooltip {')) ?? '';
    expect(tip).toMatch(/width: max-content/);
    expect(tip).toMatch(/min-width: min\(12rem, calc\(100% - 16px\)\)/);
    expect(tip).toMatch(/max-width: min\(20rem, calc\(100% - 16px\)\)/);
    expect(tip).toMatch(/pointer-events: none/);
  });
});

describe('STORY-026 the Calm tabs in forced colours (CI Firefox axe, color-contrast)', () => {
  it('STORY-026 forced colours: every Calm tab pairs system colours (Canvas with LinkText or CanvasText), the label inherits them, and no fixed colour or transparent fill is used', () => {
    const all = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
    const blocks = [...all.matchAll(/@media \(forced-colors: active\) \{([\s\S]*?)\n\}/g)].map((m) => m[1]!).filter((b) => b.includes('.calm-tab-link'));
    expect(blocks).toHaveLength(1);
    const b = blocks[0]!;
    expect(b).toMatch(/\.calm-tab-link \{[^}]*background: Canvas[^}]*color: LinkText/);
    expect(b).toMatch(/\.calm-tab-link span \{ color: inherit; \}/);
    expect(b).toMatch(/\[aria-current='page'\] \{[^}]*background: Canvas[^}]*color: CanvasText/);
    expect(b).not.toMatch(/#[0-9a-f]{3,8}|rgb|transparent/i);
  });
});
