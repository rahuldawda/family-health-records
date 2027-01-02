// STORY-133 AC30 (OD-068): what Calm takes from the drawings 20-calm-*, read from the style sheets and the markup: its top line, the one button for what waits, its lists. Its text sizes stay.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { StackedRow } from '../src/reports/ReportRow.tsx';
import { byId, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const css = readFileSync(new URL('../src/calm.css', import.meta.url), 'utf8');
const rule = (selector: string): string => { const at = css.indexOf(`${selector} {`); return at < 0 ? '' : css.slice(at, css.indexOf('}', at)); };

describe('STORY-133 AC30 Calm in the look', () => {
  it('STORY-133 AC30 the name and "Settings" are words on the page, without a box, and keep their targets', () => {
    expect(rule("html[data-ui-mode='calm'] .calm-bar .whose-button")).toMatch(/min-height: max\(56px,.*border: 0;.*background: none/);
    expect(rule("html[data-ui-mode='calm'] .calm-bar")).toContain('border-bottom: 0');
    expect(rule("html[data-ui-mode='calm'] .calm-settings")).not.toContain('height');
  });
  it('STORY-133 AC30 nothing in the new rules for the top line, the lists and a test sets a text size', () => {
    const from = css.indexOf('/* The top of a tab'); const to = css.indexOf('/* The way to the emergency card');
    expect(from).toBeGreaterThan(0); expect(to).toBeGreaterThan(from);
    expect(css.slice(from, to)).not.toMatch(/font-size|line-height/);
  });
  it('STORY-133 AC30 a report in the list is read as what it is, its date, from where, and what waits', () => {
    const html = render(<ul><StackedRow r={{ id: 'd1', typeKey: 'lab_report', documentDate: '2026-12-12', lab: 'Sample Path Labs', counts: { out: 0, outHigh: 0, outLow: 0, waiting: 2 }, handwritten: false } as never} person={null} showPerson={false} canCheck /></ul>);
    expect(text(byId(html, 'reports-row-d1')).replace(/\s+/g, ' ').trim()).toBe('Lab report 12 Dec 2026 Sample Path Labs 2 to check');
  });
});
