// STORY-015 (S5-B10 on Android, AC2 and AC3): the values of a report and the page entries. Each value has its own "See on report", named for a screen reader; a report in Trash offers none.
// Rendered through the recording double (helpers/recording-rn.tsx). Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { ListedValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { by, elements, pageText } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { ReportValues } = await import('../src/reports/ReportValues.tsx');
const { PageEntries } = await import('../src/reports/PageEntries.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const value = { id: 'v1', name: 'LDL cholesterol', value: '142', unit: 'mg/dL', range: null, state: null, unverified: false, waiting: true, pageNo: 1, box: null } as unknown as ListedValue;
const list = (inTrash: boolean) => render(<ReportValues status="ready" values={[value]} date="14 Jun 2026" inTrash={inTrash} onSee={noop} onRetry={noop} />);

/** STORY-132: a row opens a sheet with what can be done; drawn here with that sheet open. */
const chosen = vi.hoisted(() => ({ id: null as string | null }));
vi.mock('react', async (load) => { const real = await load<typeof import('react')>(); return { ...real, useState: (init: unknown) => (init === null && chosen.id ? [chosen.id, () => {}] : real.useState(init)) }; });

describe('STORY-015 report values and page entries on Android', () => {
  it('STORY-015 each value has "See on report", its hint names the test and date', () => {
    chosen.id = 'v1';
    const html = list(false);
    chosen.id = null;
    expect(pageText(html)).toContain('LDL cholesterol');
    expect(by(html, 'report-value-tocheck-v1')).toBeDefined();
    expect(String(by(html, 'report-value-see-v1')!.props.accessibilityHint)).toContain('LDL cholesterol');
    expect(String(by(html, 'report-value-see-v1')!.props.accessibilityHint)).toContain('14 Jun 2026');
  });

  it('STORY-015 a report in Trash offers no "See on report"', () => {
    const html = list(true);
    expect(by(html, 'report-value-deleted-v1')).toBeDefined();
    expect(by(html, 'report-value-see-v1')).toBeUndefined();
  });

  it('STORY-015 one entry a page, in words', () => {
    const html = render(<PageEntries pages={3} onPage={noop} />);
    expect(elements(html).filter((e) => e.id?.startsWith('report-page-link-')).map((e) => e.id)).toEqual(['report-page-link-1', 'report-page-link-2', 'report-page-link-3']);
    expect(by(html, 'report-page-link-3')!.props.accessibilityLabel).toBe('Page 3 of 3');
  });
});
