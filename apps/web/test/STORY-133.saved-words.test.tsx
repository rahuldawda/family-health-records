// STORY-133 (web): the Saved page and the check page in Standard say only what the page does not show otherwise (clinical decision of 2 January 2027; docs/design/look/components.md section 13). Made-up people only.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UploadSaved } from '../src/upload/UploadSaved.tsx';

const noop = () => {};
const draw = (values: Record<string, unknown>, o: { check?: boolean; look?: 'standard' | 'calm'; removedPages?: number } = {}) => renderToStaticMarkup(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <UploadSaved
      look={o.look} personName="Asha Synthetic" onDone={noop} onCheck={o.check ? noop : undefined}
      result={{ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: o.removedPages ?? 0, hasText: true, values: { state: 'saved', count: 28, toCheck: 3, unreadPages: 0, unreadRows: 0, dated: true, ...values } } as never}
    />
  </I18nextProvider>);
const words = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/&#x27;/g, "'").split('|').map((x) => x.trim()).filter(Boolean);
const classOf = (html: string, id: string) => new RegExp(`<button[^>]*class="([^"]*)"[^>]*data-testid="${id}"`).exec(html)?.[1] ?? '';

describe('STORY-133 AC35 the Saved page in Standard', () => {
  it('STORY-133 AC35 some are in Trends and some wait: whose reports, how many are in Trends, and the number on the filled button; "Done" is words', () => {
    const html = draw({}, { check: true });
    expect(words(html)).toEqual(["Saved to Asha Synthetic's reports", '25 values in Trends, unverified. Compare them with your own copy.', 'Check 3 values', 'Done']);
    expect([classOf(html, 'upload-check-values'), classOf(html, 'upload-done')].map((c) => c.includes('btn-primary'))).toEqual([true, false]);
  });
  it('STORY-133 AC35 a person who may not check reads how many wait, and "Done" is the filled one', () => {
    const html = draw({});
    expect(words(html)).toEqual(["Saved to Asha Synthetic's reports", '25 values in Trends, unverified. Compare them with your own copy.', '3 values to check', 'Done']);
    expect(classOf(html, 'upload-done')).toContain('btn-primary');
  });
  it('STORY-133 AC35 every line that says something is missing stays, and so does the line of a page that is gone for good', () => {
    const say = (v: Record<string, unknown>, o = {}) => words(draw(v, { check: true, ...o })).join(' ');
    expect(say({ dated: false })).toContain('This report has no date, so its values cannot show in Trends.');
    expect(say({ unreadPages: 2, unreadRows: 1 })).toMatch(/2 pages could not be read\. Some rows could not be read\. Look at your own copy for the rest\./);
    expect(say({}, { removedPages: 1 })).toMatch(/1 (blank )?page/);
    for (const state of ['none', 'unreadable', 'not_saved', 'not_read']) expect(say({ state, count: 0, toCheck: 0 })).toContain('own copy');
  });
  it('STORY-133 AC35 Calm keeps its sentences', () => {
    const html = draw({}, { check: true, look: 'calm' });
    expect(words(html)).toContain('The app read 28 values from this report.'); expect(words(html).join(' ')).toContain('3 values are waiting to be checked.');
  });
});
