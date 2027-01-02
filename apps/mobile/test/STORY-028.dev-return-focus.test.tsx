import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { content, high, nonKeyCodes, UNITS } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');
const { openTrendFromHome } = await import('../src/summary/trend-entry.ts');

const codes = nonKeyCodes(7);
const view = content(codes.map((c, i) => high(c, '50', `2026-02-0${i + 1}`, UNITS[c] ?? 'mg/dL')));
const draw = () => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion view={view} look="calm" onOpenCard={() => {}} /></I18nextProvider>);

describe('STORY-028 coming back from a card that Show all had added (Android; Calm has the cards, Standard lists every result: STORY-132)', () => {
  it('STORY-028 collapsed without a return card; open again with every card when the return card was in the hidden part', () => {
    expect((draw().match(/data-testid="summary-card-/g) ?? []).length).toBe(5);
    openTrendFromHome(view.kind === 'content' ? view.summary.outAll[6]!.code : '');
    const h = draw();
    expect((h.match(/data-testid="summary-card-/g) ?? []).length).toBe(7);
    expect(h).not.toContain('summary-out-more');
  });
});
