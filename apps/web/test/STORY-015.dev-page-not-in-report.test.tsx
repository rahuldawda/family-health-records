// STORY-015 AC3 (design section 96, Low): a page number past the last one says that the page is not in the report, not that the report is gone, and offers no size or page buttons.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { ReportPage, type ReportPageProps } from '../src/reports/ReportPage.tsx';

const noop = () => {};
const html = (k: 'no_page' | 'gone') => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ReportPage pageNo={9} pageCount={3} report={null} row={null} state={{ k } as ReportPageProps['state']} zoom={0} look="standard" onBack={noop} onZoom={noop} onPage={noop} onRetry={noop} /></I18nextProvider>);

describe('STORY-015 AC3 a page that is not in the report (web)', () => {
  it('STORY-015 AC3 says so', () => {
    expect(html('no_page')).toMatch(/data-testid="report-page-gone">This page is not in this report\.</);
    expect(html('no_page')).not.toContain('not available');
  });
  it('STORY-015 AC3 has Back, and no size or page buttons', () => {
    const h = html('no_page');
    expect(h).toContain('data-testid="report-page-back"');
    for (const id of ['report-page-bigger', 'report-page-smaller', 'report-page-size', 'report-page-prev', 'report-page-next', 'report-page-retry']) expect(h).not.toContain(`data-testid="${id}"`);
  });
  it('STORY-015 AC3 a report that is gone still says that', () => {
    expect(html('gone')).toContain('This report is not available any more.');
  });
});
