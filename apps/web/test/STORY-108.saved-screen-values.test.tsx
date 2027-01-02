// STORY-108 AC14 (web): the words of UP-9 and UP-7 about the values, the ids of design contract S5-A12, and the failure sentences. Synthetic people only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UploadReview } from '../src/upload/UploadReview.tsx';
import { UploadSaved } from '../src/upload/UploadSaved.tsx';

const cat = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/upload.json'), 'utf8')) as { upload: Record<string, unknown> }).upload as Record<string, string> & { values: Record<string, string> };
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const words = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
const text = (html: string, id: string) => { const m = new RegExp(`data-testid="${id}"[^>]*>([^<]*)<`).exec(html); return m ? words(m[1]!) : undefined; };
const noop = () => {};
const R = (values: Record<string, unknown>) => ({ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0, hasText: true, values: { state: 'saved', count: 3, toCheck: 1, unreadPages: 0, unreadRows: 0, dated: true, ...values } });
const saved = (values: Record<string, unknown> = {}) => render(<UploadSaved look="calm" result={R(values) as never} personName="Asha Synthetic" onDone={noop} />);
const n = (s: string, count: number) => s.replace('{{count}}', String(count));

describe('STORY-108 AC14 UP-9 on the web', () => {
  it('STORY-108 AC14 says whose reports, then how many were read, how many are in Trends and how many wait', () => {
    const h = saved();
    expect(text(h, 'upload-saved')).toBe("Saved to Asha Synthetic's reports");
    expect(text(h, 'upload-values-read')).toBe(n(cat.values.read_other!, 3));
    expect(text(h, 'upload-values-trends')).toBe(n(cat.values.someInTrends_other!, 2));
    expect(text(h, 'upload-values-waiting')).toBe(`${n(cat.values.waiting_one!, 1)} ${cat.values.waitingTrends_one}`);
    expect(h.indexOf('data-testid="upload-saved"')).toBeLessThan(h.indexOf('upload-values-read'));
    expect(h).not.toContain('upload-check-values');
  });
  it('STORY-108 AC14 a waiting value that cannot be drawn gets no promise of a chart', () => {
    expect(text(saved({ undrawable: true }), 'upload-values-waiting')).toBe(`${n(cat.values.waiting_one!, 1)} ${cat.values.waitingTrendsMaybe_one}`);
    expect(text(saved({ toCheck: 2, undrawable: true }), 'upload-values-waiting')).toBe(`${n(cat.values.waiting_other!, 2)} ${cat.values.waitingTrendsMaybe_other}`);
  });
  it('STORY-108 AC14 one value uses the singular', () => {
    const h = saved({ count: 1, toCheck: 0 });
    expect(text(h, 'upload-values-read')).toBe(n(cat.values.read_one!, 1));
    expect(text(h, 'upload-values-trends')).toBe(n(cat.values.allInTrends_one!, 1));
  });
  it('STORY-108 AC14 without a date nothing says the values are in Trends', () => {
    const h = saved({ dated: false });
    expect(text(h, 'upload-values-no-date')).toBe(cat.values.noDate);
    expect(h).not.toContain('upload-values-trends');
    expect(text(h, 'upload-values-waiting')).toBe(n(cat.values.waiting_one!, 1));
  });
  it('STORY-108 AC7 the other cases each have their own sentence, and unread parts end with the own copy', () => {
    expect(text(saved({ state: 'none', count: 0 }), 'upload-values-none')).toBe(cat.values.none);
    expect(text(saved({ state: 'unreadable', count: 0 }), 'upload-values-unreadable')).toBe(cat.values.unreadable);
    expect(text(saved({ state: 'not_saved', count: 0 }), 'upload-values-not-saved')).toBe(cat.values.notSaved);
    expect(text(saved({ state: 'not_read', count: 0 }), 'upload-values-not-read')).toBe(cat.savedNotRead);
    const h = saved({ unreadPages: 2, unreadRows: 1 });
    expect(text(h, 'upload-values-pages-unread')).toBe(n(cat.values.pagesUnread_other!, 2));
    expect(text(h, 'upload-values-rows-unread')).toBe(cat.values.rowsUnread);
    expect(h.match(/upload-values-own-copy/g)).toHaveLength(1);
  });
});

describe('STORY-108 UP-7 on the web', () => {
  const review = (o: Record<string, unknown> = {}) => render(<UploadReview person="Asha Synthetic" result={{ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0, hasValues: true }} online saving={false} failed={false} onSave={noop} onCancel={noop}
    suggestions={{ type: 'lab_report', date: null, lab: '', doctor: '', namedId: null }} people={[{ id: 'p', name: 'Asha Synthetic', isYou: true }]} personId="p" today="2026-12-23" {...o} />);
  it('STORY-108 AC14 with no date and values read, the cost of a missing date is said under the date and read with it', () => {
    const h = review();
    expect(text(h, 'upload-values-date-help')).toBe(cat.values.dateHelp);
    expect(h).toMatch(/<fieldset[^>]*aria-describedby="upload-values-date-help"/);
  });
  it('STORY-108 AC14 not said with a date, with no values, or for a type that is not read', () => {
    for (const o of [{ suggestions: { type: 'lab_report', date: '2026-06-14', lab: '', doctor: '', namedId: null } }, { suggestions: { type: 'bill', date: null, lab: '', doctor: '', namedId: null } }, { result: { kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0 } }])
      expect(review(o)).not.toContain('upload-values-date-help');
  });
  it.each([[undefined, 'saveFailed'], ['limit', 'saveLimit']] as const)('STORY-108 AC10 AC11 a failure of kind %s says %s', (failure, key) => {
    expect(text(review({ failed: true, failure }), 'upload-save-failed')).toBe(cat[key]);
  });
  it('STORY-108 AC11 a save with no answer says it may not be saved yet, and never that nothing was added', () => {
    const h = review({ unsure: true });
    expect(text(h, 'upload-save-unsure')).toBe(cat.saveUnsure);
    expect(h).not.toContain('upload-save-failed');
  });
});

describe('STORY-108 AC14 UP-9 "Check them" on the web', () => {
  const offered = (values: Record<string, unknown> = {}) => render(<UploadSaved look="calm" result={R(values) as never} personName="Asha Synthetic" onDone={noop} onCheck={noop} />);
  const button = (h: string, id: string) => new RegExp(`<button[^>]*data-testid="${id}"[^>]*>`).exec(h)?.[0] ?? '';
  it.each([{}, { dated: false }, { undrawable: true }])('STORY-108 AC14 values wait and the person may check it (%o): an outlined "Check it" before "Done", which stays the main button', (values) => {
    const h = offered(values);
    expect(text(h, 'upload-check-values')).toBe('Check it');
    expect(button(h, 'upload-check-values')).toContain('btn-outlined');
    expect(button(h, 'upload-done')).toContain('btn-primary');
    expect(h.indexOf('upload-check-values')).toBeLessThan(h.indexOf('upload-done'));
  });
  it('STORY-108 AC14 a person who may not check gets no button, and the waiting line stays', () => {
    const h = saved();
    expect(h).not.toContain('upload-check-values');
    expect(text(h, 'upload-values-waiting')).toBeDefined();
  });
  it.each([{ toCheck: 0 }, { state: 'none', count: 0, toCheck: 0 }, { state: 'unreadable', count: 0, toCheck: 0 }, { state: 'not_saved', count: 0, toCheck: 0 }, { state: 'not_read', count: 0, toCheck: 0 }])(
    'STORY-108 AC14 nothing waits (%o): no button, also for a person who may check', (values) => {
      const h = offered(values);
      expect(h).toContain('upload-done');
      expect(h).not.toContain('upload-check-values');
    });
});
