import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { SummaryRegion } from '../src/summary/SummaryRegion.tsx';
import { openTrendFromHome } from '../src/summary/trend-entry.ts';
import { content, high, nonKeyCodes, UNITS } from './helpers/summary-fixtures.ts';

const codes = nonKeyCodes(7);
const view = content(codes.map((c, i) => high(c, '50', `2026-02-0${i + 1}`, UNITS[c] ?? 'mg/dL')));
const draw = () => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion view={view} onOpenCard={() => {}} hrefOf={() => '/trends'} /></I18nextProvider>);

describe('STORY-028 coming back from a card that Show all had added', () => {
  it('STORY-028 without a return card the section stays collapsed with its Show all button', () => {
    const h = draw();
    expect(h).toContain('summary-out-more');
    expect((h.match(/data-testid="summary-card-/g) ?? []).length).toBe(5);
  });
  it('STORY-028 with a return card in the hidden part the section is open again, every card is there, and Show all is gone', () => {
    const hidden = view.kind === 'content' ? view.summary.outAll[6]!.code : '';
    openTrendFromHome(hidden);
    const h = draw();
    expect((h.match(/data-testid="summary-card-/g) ?? []).length).toBe(7);
    expect(h).toContain(`data-testid="summary-card-${hidden}"`);
    expect(h).not.toContain('summary-out-more');
  });
  it('STORY-028 a link is named by its visible text plus only the unit in words, not by the whole sentence twice', () => {
    const h = draw();
    const label = /data-testid="summary-card-[A-Z_]+"[^>]*aria-label="([^"]*)"/.exec(h)?.[1] ?? '';
    expect(label.split(', ').length).toBeLessThanOrEqual(3);
    expect(label).not.toMatch(/report range under \d+,/);
  });
});
