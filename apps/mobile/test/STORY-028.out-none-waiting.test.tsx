// STORY-028 AC-4 and AC-7 acceptance (Android, qa-lead; design review of 23 Dec 2026, finding 1): the only checked value has no range and two High values wait. Home must not read as "all is well".
// From the two reads the app really makes (chart_values never returns a waiting value; trends_counts counts them) to the screen. Synthetic values only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createSummaryApi, createSummaryController } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { byId, idsOf, text } from './helpers/html.ts';
import { noRange } from './helpers/summary-fixtures.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { SummaryRegion } = await import('../src/summary/SummaryRegion.tsx');

async function view() {
  const fetchFn = (async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    const body = url.endsWith('/chart_values') ? [noRange('GLU_FASTING', '90', '2026-02-01')]
      : url.endsWith('/trends_counts') ? [{ marker_code: 'K', confirmed_count: 0, unverified_count: 0, pending_count: 1, report_count: 1 }, { marker_code: 'TSH', confirmed_count: 0, unverified_count: 0, pending_count: 1, report_count: 1 }] : [];
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  const api = createSummaryApi({ url: 'https://synthetic.invalid', publishableKey: 'synthetic', fetchFn });
  const controller = createSummaryController((person) => api.read('token', person));
  controller.show('00000000-0000-4000-8000-0000000000a1');
  for (let i = 0; i < 100 && controller.state().view.kind === 'loading'; i++) await new Promise((r) => setTimeout(r, 5));
  return controller.state().view;
}

describe('STORY-028 nothing High or Low while High values wait (Android)', () => {
  it.each(['standard', 'calm'] as const)('STORY-028 AC-4 AC-7 %s: no tick and no "none out of range"; the count of waiting values is directly under the line, before "Latest results"', async (look) => {
    const html = renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><SummaryRegion view={await view()} look={look} /></I18nextProvider>);
    expect(text(byId(html, 'summary-out-none'))).toBe('No High or Low in the latest results.');
    expect(text(byId(html, 'summary-waiting-more'))).toBe('2 more to check');
    const ids = idsOf(html);
    expect(ids).not.toContain('summary-out-none-icon-check');
    expect(ids.indexOf('summary-waiting-more')).toBe(ids.indexOf('summary-out-none') + 1);
    expect(ids.indexOf('summary-waiting-more')).toBeLessThan(ids.indexOf(look === 'calm' ? 'summary-latest' : 'summary-other')); // a result with no range stands under "No range or not sure" in Standard
    expect(html).not.toMatch(/none out of range|all (results )?(are )?normal/i);
  });
});
