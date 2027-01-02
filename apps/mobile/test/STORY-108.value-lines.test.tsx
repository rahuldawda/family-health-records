// STORY-108 AC14 (Android): the words of UP-9 about the values and the failure sentences of UP-7, with the ids of design contract S5-A12. Synthetic people only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { color } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { by } = await import('./helpers/upload-rn.tsx');
const { UploadSaved } = await import('../src/upload/UploadSaved.tsx');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');

const cat = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../../../packages/i18n/locales/en/upload.json'), 'utf8')) as { upload: Record<string, unknown> }).upload as Record<string, string> & { values: Record<string, string> };
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const n = (s: string, count: number) => s.replace('{{count}}', String(count));
const R = (values: Record<string, unknown>) => ({ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0, hasText: true, values: { state: 'saved', count: 3, toCheck: 1, unreadPages: 0, unreadRows: 0, dated: true, ...values } });
const saved = (values: Record<string, unknown> = {}, look?: 'calm') => render(<UploadSaved result={R(values) as never} personName="Asha Synthetic" look={look} onDone={noop} />);

describe('STORY-108 AC14 UP-9 on Android', () => {
  it.each(['standard', 'calm'] as const)('STORY-108 AC14 %s: read (Calm), in Trends, waiting, in that order, after whose reports', (look) => {
    const h = render(<UploadSaved result={R({}) as never} personName="Asha Synthetic" look={look} onDone={noop} />);
    const calm = look === 'calm';
    expect(by(h, 'upload-values-read')?.text).toBe(calm ? n(cat.values.read_other!, 3) : undefined);
    expect(by(h, 'upload-values-trends')!.text).toBe('2 values in Trends, unverified. Compare them with your own copy.');
    expect(by(h, 'upload-values-waiting')!.text).toBe(calm ? `${n(cat.values.waiting_one!, 1)} ${cat.values.waitingTrends_one}` : '1 value to check');
    expect(by(h, 'upload-saved')!.at).toBeLessThan(by(h, calm ? 'upload-values-read' : 'upload-values-trends')!.at);
    expect(by(h, 'upload-values-trends')!.at).toBeLessThan(by(h, 'upload-values-waiting')!.at);
    expect(by(h, 'upload-check-values')).toBeUndefined();
  });
  it('STORY-108 AC14 a waiting value that cannot be drawn gets no promise of a chart; Standard promises none at all', () => {
    for (const o of [{ undrawable: true }, { dated: false }, {}]) expect(by(saved(o), 'upload-values-waiting')!.text).toBe('1 value to check');
    expect(by(saved({ undrawable: true }, 'calm'), 'upload-values-waiting')!.text).toBe(`${n(cat.values.waiting_one!, 1)} ${cat.values.waitingTrendsMaybe_one}`);
    expect(by(saved({ toCheck: 2, undrawable: true }, 'calm'), 'upload-values-waiting')!.text).toBe(`${n(cat.values.waiting_other!, 2)} ${cat.values.waitingTrendsMaybe_other}`);
  });
  it('STORY-108 AC14 without a date nothing says the values are in Trends', () => {
    const h = saved({ dated: false });
    expect(by(h, 'upload-values-no-date')!.text).toBe(cat.values.noDate);
    expect(by(h, 'upload-values-trends')).toBeUndefined();
  });
  it('STORY-108 AC7 unreadable, not saved and no results are different sentences', () => {
    expect(by(saved({ state: 'unreadable', count: 0 }), 'upload-values-unreadable')!.text).toBe(cat.values.unreadable);
    expect(by(saved({ state: 'not_saved', count: 0 }), 'upload-values-not-saved')!.text).toBe(cat.values.notSaved);
    expect(by(saved({ state: 'none', count: 0 }), 'upload-values-none')!.text).toBe(cat.values.none);
  });
});

describe('STORY-108 UP-7 on Android', () => {
  const review = (o: Record<string, unknown> = {}) => render(<UploadReview person="Asha Synthetic" result={{ kind: 'made_smaller', beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0, hasValues: true }} online saving={false} failed={false} onSave={noop} onCancel={noop}
    suggestions={{ type: 'lab_report', date: null, lab: '', doctor: '', namedId: null }} people={[{ id: 'p', name: 'Asha Synthetic', isYou: true }]} personId="p" today="2026-12-23" {...o} />);
  it.each(['standard', 'calm'] as const)('STORY-108 AC14 %s: with no date and values read, the cost of a missing date is said', (look) => {
    expect(by(review({ look }), 'upload-values-date-help')!.text).toBe(cat.values.dateHelp);
    expect(by(review({ look, suggestions: { type: 'insurance_policy', date: null, lab: '', doctor: '', namedId: null } }), 'upload-values-date-help')).toBeUndefined();
  });
  it.each([[undefined, 'saveFailed'], ['limit', 'saveLimit']] as const)('STORY-108 AC10 AC11 a failure of kind %s says %s', (failure, key) => {
    expect(by(review({ failed: true, failure }), 'upload-save-failed')!.text).toBe(cat[key]);
  });
  it('STORY-108 AC11 a save with no answer says it may not be saved yet, and never that nothing was added', () => {
    const h = review({ unsure: true });
    expect(by(h, 'upload-save-unsure')!.text).toBe(cat.saveUnsure);
    expect(by(h, 'upload-save-failed')).toBeUndefined();
  });
});

describe('STORY-108 AC14 UP-9 "Check them" on Android', () => {
  const offered = (values: Record<string, unknown> = {}, look?: 'standard' | 'calm') => render(<UploadSaved result={R(values) as never} personName="Asha Synthetic" look={look} onDone={noop} onCheck={noop} />);
  it.each(['standard', 'calm'] as const)('STORY-108 AC14 %s: values wait and the person may check it: a button that says how many, before "Done". In Standard it is the main button; in Calm "Done" stays it', (look) => {
    for (const values of [{}, { dated: false }, { undrawable: true }]) {
      const h = offered(values, look);
      const button = by(h, 'upload-check-values')!;
      const done = by(h, 'upload-done')!.props.style.backgroundColor;
      expect(button.text).toBe(look === 'calm' ? 'Check it' : 'Check 1 value');
      expect([button.props.style.backgroundColor, done]).toEqual(look === 'calm' ? ['transparent', color.light.accent] : [color.light.accent, 'transparent']);
      if (look === 'calm') expect(button.props.style.borderColor).not.toBe('transparent');
      expect(button.at).toBeLessThan(by(h, 'upload-done')!.at);
    }
  });
  it('STORY-108 AC14 a person who may not check gets no button, and the waiting line stays', () => {
    const h = saved();
    expect(by(h, 'upload-check-values')).toBeUndefined();
    expect(by(h, 'upload-values-waiting')).toBeDefined();
  });
  it.each([{ toCheck: 0 }, { state: 'none', count: 0, toCheck: 0 }, { state: 'unreadable', count: 0, toCheck: 0 }, { state: 'not_saved', count: 0, toCheck: 0 }, { state: 'not_read', count: 0, toCheck: 0 }])(
    'STORY-108 AC14 nothing waits (%o): no button, also for a person who may check', (values) => {
      const h = offered(values);
      expect(by(h, 'upload-done')).toBeDefined();
      expect(by(h, 'upload-check-values')).toBeUndefined();
    });
});
