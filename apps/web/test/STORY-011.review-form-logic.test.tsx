// STORY-008 AC3, STORY-011 AC5 to AC7 (S5-A8, builder's own checks of the confirm step): the form state of UP-7 and its first render. QA's acceptance tests are separate files.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UploadReview } from '../src/upload/UploadReview.tsx';
import { bannerOpen, firstReason, initialForm, valuesOf, withDate, withPerson, withType } from '../src/upload/reviewForm.ts';

const TODAY = '2026-12-22';
const S = { type: 'lab_report', date: '2019-03-05', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: 'asha' };
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }];
const result = { kind: 'made_smaller', beforeBytes: 2000, afterBytes: 1000, keptPages: 1, removedPages: 0 } as const;
const view = (o: Record<string, unknown> = {}, look: 'standard' | 'calm' = 'standard') => render(<UploadReview person="Ravi Fixture" result={result} online saving={false} failed={false} look={look} onSave={() => {}} onCancel={() => {}} suggestions={S} people={people} personId="ravi" today={TODAY} {...o} />);
const tag = (h: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(h)?.[0] ?? null;

describe('STORY-011 AC5 the form of UP-7', () => {
  it('STORY-011 AC5 the suggested date is prefilled day first as three boxes, with the word Suggested until it is edited', () => {
    const f = initialForm('ravi', S, TODAY);
    expect(f.date).toEqual({ day: '5', month: '3', year: '2019' }); expect(f.dateSuggested).toBe(true);
    expect(withDate(f, { day: '6', month: '3', year: '2019' }).dateSuggested).toBe(false);
  });
  it('STORY-011 AC5 a suggested date in the future is treated as not found', () => {
    const f = initialForm('ravi', { ...S, date: '2027-01-01' }, TODAY); expect(f.date).toEqual({ day: '', month: '', year: '' }); expect(f.dateSuggested).toBe(false);
  });
  it('STORY-008 AC3 choosing another type removes the Suggested mark; a failed suggester preselects nothing and blocks Save with the type reason', () => {
    expect(withType(initialForm('ravi', S, TODAY), 'bill').typeSuggested).toBe(false);
    const failed = initialForm('ravi', { ...S, type: null }, TODAY); expect(failed.typeKey).toBeNull(); expect(firstReason(failed, TODAY)).toBe('type');
  });
});

describe('STORY-011 AC6 AC7 reasons in screen order and the name question', () => {
  it('STORY-011 AC6 an empty date is allowed; an impossible one blocks Save; the type reason comes before the date reason, which comes before the name question', () => {
    const f = initialForm('ravi', { ...S, type: null }, TODAY);
    expect(firstReason(withType({ ...f, date: { day: '', month: '', year: '' } }, 'bill'), TODAY)).toBe('name');
    const bad = withType({ ...f, date: { day: '31', month: '2', year: '2019' } }, 'bill'); expect(firstReason(bad, TODAY)).toBe('date');
    expect(firstReason({ ...f, date: { day: '31', month: '2', year: '2019' } }, TODAY)).toBe('type');
  });
  it('STORY-011 AC7 the banner shows for a different allowed person; picking the named person clears it with no question; keeping it enables Save', () => {
    const f = initialForm('ravi', S, TODAY); expect(bannerOpen(f)).toBe(true);
    expect(bannerOpen(withPerson(f, 'asha'))).toBe(false);
    expect(firstReason({ ...f, keptNamed: true }, TODAY)).toBeNull();
  });
  it('STORY-011 AC5 what is saved: the person, the type, a date-only string, and empty text as null', () => {
    const v = valuesOf({ ...initialForm('ravi', S, TODAY), lab: '  ', keptNamed: true }, TODAY);
    expect(v).toEqual({ personId: 'ravi', docType: 'lab_report', docDate: '2019-03-05', lab: null, doctor: 'Dr. Example Referrer' });
  });
});

describe('STORY-011 AC5 AC7 the first render', () => {
  it('STORY-011 AC7 Standard: the banner, Save aria-disabled with the name reason; the person line has no Suggested word', () => {
    const h = view();
    expect(tag(h, 'upload-name-banner')).not.toBeNull(); expect(tag(h, 'upload-name-keep')).not.toBeNull(); expect(tag(h, 'upload-name-change')).not.toBeNull();
    expect(tag(h, 'upload-save')).toContain('aria-disabled="true"'); expect(h).toContain('Please answer the question above.');
    expect(h).toContain('The name on this report looks like Asha Fixture. Is it for Ravi Fixture?');
    expect(/data-testid="upload-person-line"[^>]*>[^<]*Suggested/.test(h)).toBe(false);
  });
  it('STORY-011 AC5 Standard: type chip, the three suggested words, lab and doctor; Save is enabled with no banner when nobody else is named', () => {
    const h = view({ suggestions: { ...S, namedId: null } });
    for (const id of ['upload-type-chip', 'upload-type-suggested', 'upload-type-help', 'upload-suggest', 'upload-date-day', 'upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-lab', 'upload-doctor']) expect(tag(h, id), id).not.toBeNull();
    expect(tag(h, 'upload-name-banner')).toBeNull(); expect(tag(h, 'upload-save')).not.toContain('aria-disabled');
  });
  it('STORY-011 AC5 empty: no Suggested word on the fields; the type is Other with its word', () => {
    const h = view({ suggestions: { type: 'other', date: null, lab: '', doctor: '', namedId: null } });
    for (const id of ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested']) expect(tag(h, id), id).toBeNull();
    expect(tag(h, 'upload-type-suggested')).not.toBeNull();
  });
  it('STORY-011 AC5 Calm: no type chip, lab or doctor; the date line, Change, the person Change button and the banner', () => {
    const h = view({}, 'calm');
    for (const id of ['upload-type-chip', 'upload-lab', 'upload-doctor']) expect(tag(h, id), id).toBeNull();
    for (const id of ['upload-date-line', 'upload-date-change', 'upload-person-change', 'upload-name-banner']) expect(tag(h, id), id).not.toBeNull();
    expect(h).toContain('Date of report: 5 Mar 2019');
  });
  it('STORY-008 AC3 Calm: the type question shows only for Other or a failed suggester', () => {
    expect(tag(view({}, 'calm'), 'upload-type-question')).toBeNull();
    expect(tag(view({ suggestions: { ...S, type: null } }, 'calm'), 'upload-type-question')).not.toBeNull();
    expect(tag(view({ suggestions: { ...S, type: 'other' } }, 'calm'), 'upload-type-question')).not.toBeNull();
  });
});
