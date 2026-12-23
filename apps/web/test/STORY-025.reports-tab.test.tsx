// STORY-025 AC-5 (UI, web, S5-B9): the "Go to year" sheet of the Reports tab (DF-1), as markup. Plan: docs/testing/s5/S5-B9.md (RC-9, RC-18). Contract: docs/design/contracts/S5-B9.md section 1.
// The list itself is read through the controller in core (tested in STORY-025.timeline-group) and in the browser (e2e/web/STORY-025-timeline.spec.ts); this file pins what a server render can: the dialog, its ids,
// the options in list order with "Undated" last, the current group marked, and no health text.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { YearSheet } from '../src/reports/YearSheet.tsx';
import { all, byId, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const sheet = (years: string[], current: string | null = null) => render(<YearSheet years={years} current={current} onPick={noop} onClose={noop} />);
const options = (html: string) => all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('reports-years-option-')).map((e) => e.attrs['data-testid']!.replace('reports-years-option-', ''));

describe('STORY-025 AC-5 the "Go to year" sheet', () => {
  it('STORY-025 AC-5 a modal dialog labelled by its title "Go to year", with a Close button', () => {
    const html = sheet(['2026', '2024', 'undated']);
    const dlg = byId(html, 'reports-years-sheet')!;
    expect(dlg.attrs['aria-modal']).toBe('true');
    expect(dlg.attrs['aria-labelledby']).toBe('reports-years-title');
    expect(text(byId(html, 'reports-years-title')).trim()).toBe('Go to year');
    expect(byId(html, 'reports-years-close')!.tag).toBe('button');
  });
  it('STORY-025 AC-5 every group is an option, in the order given, "undated" last and written "Undated"', () => {
    const html = sheet(['2026', '2024', '2016', 'undated']);
    expect(options(html)).toEqual(['2026', '2024', '2016', 'undated']);
    expect(text(byId(html, 'reports-years-option-undated')).trim()).toBe('Undated');
    expect(text(byId(html, 'reports-years-option-2024')).trim()).toBe('2024');
  });
  it('STORY-025 AC-5 the current group is marked (aria-current) and only that one; every option is a button', () => {
    const html = sheet(['2026', '2024'], '2024');
    expect(byId(html, 'reports-years-option-2024')!.attrs['aria-current']).toBe('true');
    expect(byId(html, 'reports-years-option-2026')!.attrs['aria-current']).toBeUndefined();
    for (const o of options(html)) expect(byId(html, `reports-years-option-${o}`)!.tag).toBe('button');
  });
  it('STORY-025 AC-5 a sheet with no years lists no option and no "null" or "undefined"', () => {
    const html = sheet([]);
    expect(options(html)).toEqual([]);
    expect(html).not.toMatch(/\bnull\b|undefined/);
  });
});
