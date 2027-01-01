// STORY-028 (developer tests, web): the findings of the design review of 23 Dec 2026 (docs/design/reviews/s5-b8-summary.md). The qa-lead's acceptance tests are separate, protected files.
import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import type { SummaryView } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { SummaryRegion, type SummaryRegionProps } from '../src/summary/SummaryRegion.tsx';
import { content, fine, high, noRange, row } from './helpers/summary-fixtures.ts';

const draw = (p: SummaryRegionProps) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion {...p} /></I18nextProvider>);
const waitingRow = row({ marker_code: 'K', verification_status: 'pending' });
const at = (html: string, id: string) => html.indexOf(`data-testid="${id}"`);

describe('STORY-028 AC-4 nothing High or Low is not "all is well"', () => {
  const view = content([noRange('GLU_FASTING', '90', '2026-02-01'), waitingRow, waitingRow]);
  for (const look of ['standard', 'calm'] as const) {
    it(`STORY-028 (${look}) the words say only what is shown, with no tick, and the waiting line comes directly under them, before "Latest results", once`, () => {
      const html = draw({ view, look });
      expect(html).toMatch(/data-testid="summary-out-none">No High or Low in the latest results\.<\/p><p class="summary-note" data-testid="summary-waiting-more">2 values are still waiting to be checked\.<\/p><\/div>/);
      expect(html).not.toContain('icon-check');
      expect(html).not.toContain('None out of range');
      expect(at(html, 'summary-waiting-more')).toBeLessThan(at(html, 'summary-latest'));
      expect(html.match(/data-testid="summary-waiting-more"/g)).toHaveLength(1);
    });
  }
  it('STORY-028 with something out of range the waiting line stays under the last section', () => {
    const html = draw({ view: content([high('K', '6.1', '2026-03-01', 'mmol/L'), fine('GLU_FASTING', '90', '2026-02-01'), waitingRow]) });
    expect(at(html, 'summary-waiting-more')).toBeGreaterThan(at(html, 'summary-card-GLU_FASTING'));
    expect(html.match(/data-testid="summary-waiting-more"/g)).toHaveLength(1);
  });
});

describe('STORY-028 Calm after a failed read', () => {
  const offline: SummaryView = { kind: 'offline' };
  it('STORY-028 the device says it is online: "Try again" is there', () => {
    const html = draw({ view: offline, look: 'calm', online: true });
    expect(html).toContain('data-testid="summary-retry"');
    expect(html).toContain('Try again');
  });
  it('STORY-028 the device says it is offline: "Needs a connection" only', () => {
    const html = draw({ view: offline, look: 'calm', online: false });
    expect(html).toContain('Needs a connection');
    expect(html).not.toContain('summary-retry');
  });
});

describe('STORY-028 a card whose value Trends cannot draw', () => {
  const view = content([high('K', '6.1', '2026-03-01', 'mmol/L', { value_normalised: null, unit_normalised: null }), fine('GLU_FASTING', '90', '2026-02-01')]);
  it('STORY-028 is plain text, and the card beside it is still a link', () => {
    const html = draw({ view, onOpenCard: () => {}, hrefOf: () => '/trends' });
    expect(html).toMatch(/<div[^>]*data-testid="summary-card-K"/);
    expect(html).toMatch(/<a[^>]*data-testid="summary-card-GLU_FASTING"/);
  });
});

describe('STORY-028 AC-6 keyboard focus stays clear of a bottom bar (WCAG 2.4.11)', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  it('STORY-028 the page scroll area ends the bar height plus space 4 above the window end, for both bars, below the rail width', () => {
    const block = css.slice(css.indexOf('@media not all and (min-width: 48rem)'));
    expect(block).toContain('html:has(.appnav) { scroll-padding-bottom: calc(clamp(var(--nav-one-row), (20rem - 100vw) * 999, var(--nav-two-rows)) + var(--space-4)); }');
    expect(css).toContain('--nav-one-row: calc(max(var(--size-tab), var(--type-caption-line) + 36px) + 1px);');
    expect(block).toContain('html:has(.calm-tabs) { scroll-padding-bottom: calc(max(72px, 2 * 8px + 32px + 4px + 1.75rem) + var(--space-4)); }');
  });
});
