// STORY-025 AC-4 (UI, mobile, S5-B9): the "Go to year" sheet of the Reports tab (DF-1) on Android, as markup with the react-native stub. Plan: docs/testing/s5/S5-B9.md (RC-9, RC-18).
// Contract: docs/design/contracts/S5-B9.md section 1. The list is tested in core (STORY-025.timeline-group) and on a device (e2e/mobile/STORY-025-timeline.yaml).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { YearSheet } = await import('../src/reports/YearSheet.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const sheet = (years: string[], current: string | null = null) => render(<YearSheet years={years} current={current} onPick={noop} onClose={noop} />);
const options = (html: string) => all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('reports-years-option-')).map((e) => e.attrs['data-testid']!.replace('reports-years-option-', ''));

describe('STORY-025 AC-4 the "Go to year" sheet on Android', () => {
  it('STORY-025 AC-4 the sheet has its title "Go to year" and a Close button', () => {
    const html = sheet(['2026', '2024', 'undated']);
    expect(byId(html, 'reports-years-sheet')).not.toBeNull();
    expect(text(byId(html, 'reports-years-title'))).toContain('Go to year');
    expect(byId(html, 'reports-years-close')).not.toBeNull();
  });
  it('STORY-025 AC-4 every group is an option in the order given, "undated" last and written "Undated"', () => {
    const html = sheet(['2026', '2024', '2016', 'undated']);
    expect(options(html)).toEqual(['2026', '2024', '2016', 'undated']);
    expect(text(byId(html, 'reports-years-option-undated'))).toContain('Undated');
  });
  it('STORY-025 AC-4 every option and Close is a button for a screen reader', () => {
    const html = sheet(['2026', '2024'], '2024');
    for (const id of ['reports-years-option-2026', 'reports-years-option-2024', 'reports-years-close']) expect(byId(html, id)!.attrs.role, id).toBe('button');
  });
  it('STORY-025 AC-4 no "null" or "undefined" in the sheet', () => { expect(text(byId(sheet(['2026']), 'reports-years-sheet'))).not.toMatch(/\bnull\b|undefined/); });
});
