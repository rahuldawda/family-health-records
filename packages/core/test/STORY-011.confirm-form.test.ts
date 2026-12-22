// STORY-008 AC3, STORY-011 AC5 to AC7 (S5-A8): the pure form logic of the confirm step (UP-7), shared by web and Android, and `commit(values)` of the upload job.
// Module under test: packages/core/src/extraction/confirm-form.ts and upload-job.ts (exported from @fhr/core).
import { describe, expect, it, vi } from 'vitest';
import { bannerOpen, firstReason, initialForm, prepareUpload, valuesOf, withDate, withPerson, withType } from '../src/index.ts';

const TODAY = '2026-12-22';
const S = { type: 'lab_report', date: '2019-03-05', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: 'asha' };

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
    expect(firstReason(withType({ ...f, date: { day: '31', month: '2', year: '2019' } }, 'bill'), TODAY)).toBe('date');
    expect(firstReason({ ...f, date: { day: '31', month: '2', year: '2019' } }, TODAY)).toBe('type');
  });
  it('STORY-011 AC7 the banner shows for a different allowed person; picking the named person clears it with no question; keeping it enables Save', () => {
    const f = initialForm('ravi', S, TODAY); expect(bannerOpen(f)).toBe(true);
    expect(bannerOpen(withPerson(f, 'asha'))).toBe(false);
    expect(firstReason({ ...f, keptNamed: true }, TODAY)).toBeNull();
  });
  it('STORY-011 AC5 what is saved: the person, the type, a date-only string, and empty text as null', () => {
    expect(valuesOf({ ...initialForm('ravi', S, TODAY), lab: '  ', keptNamed: true }, TODAY)).toEqual({ personId: 'ravi', docType: 'lab_report', docDate: '2019-03-05', lab: null, doctor: 'Dr. Example Referrer' });
  });
});

describe('STORY-011 AC5 commit(values) sends what the person confirmed', () => {
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, ...Array.from({ length: 60 }, (_, i) => i)]);
  const ports = () => {
    const bodies: Record<string, unknown>[] = [];
    return { bodies, p: {
      limits: { maxUploadBytes: 1_000_000 },
      engines: { strip: vi.fn(), optimise: vi.fn(), cleanImage: vi.fn(async () => ({ ok: true as const, bytes: jpeg.slice(0, 40) })), pageTexts: vi.fn(async () => []) },
      hash: vi.fn(async () => 'a'.repeat(64)),
      api: { createUpload: vi.fn(async (b: Record<string, unknown>) => { bodies.push(b); return { ok: true as const, documentId: 'd1', url: 'u', headers: {}, duplicate: false }; }), savePages: vi.fn(async () => true), put: vi.fn(async () => true), complete: vi.fn(async () => 'ready' as const) },
      log: vi.fn(),
    } };
  };
  const input = { profileId: 'ravi', docType: 'other', docDate: null, labOrHospital: null, doctor: null, isHandwritten: false, file: { type: 'image/jpeg', size: jpeg.length, read: async () => jpeg } };
  it('STORY-011 AC5 the confirmed person, type, date, lab and doctor replace the input; without values the input is sent', async () => {
    const a = ports(); const r = await prepareUpload(input, a.p as never); expect(r.ok).toBe(true);
    if (r.ok) await r.commit({ personId: 'asha', docType: 'bill', docDate: '2019-03-05', lab: 'L', doctor: null });
    expect(a.bodies[0]).toMatchObject({ profile_id: 'asha', doc_type: 'bill', doc_date: '2019-03-05', lab_or_hospital: 'L', doctor: null });
    const b = ports(); const r2 = await prepareUpload(input, b.p as never);
    if (r2.ok) await r2.commit();
    expect(b.bodies[0]).toMatchObject({ profile_id: 'ravi', doc_type: 'other', doc_date: null });
    expect(input.profileId).toBe('ravi');
  });
});

import { mayAddFor } from '../src/index.ts';
describe('STORY-011 AC7 security 5 and 6 who may be compared and named; what the person never saw is not saved', () => {
  it('STORY-011 AC7 not a waiting child, not a withdrawn profile, and for a member only themselves', () => {
    expect(mayAddFor({ id: 'a' }, null)).toBe(true);
    expect(mayAddFor({ id: 'a', waiting: true }, null)).toBe(false);
    expect(mayAddFor({ id: 'a', withdrawn: true }, null)).toBe(false);
    expect(mayAddFor({ id: 'a' }, 'me')).toBe(false); expect(mayAddFor({ id: 'me' }, 'me')).toBe(true);
  });
  it('STORY-011 AC7 a named person outside the allowed ids is not used: no banner', () => {
    expect(bannerOpen(initialForm('ravi', S, TODAY, ['ravi']))).toBe(false);
    expect(bannerOpen(initialForm('ravi', S, TODAY, ['ravi', 'asha']))).toBe(true);
  });
  it('STORY-011 AC5 where lab and doctor are not shown (Calm) they are saved as null, shown they are kept', () => {
    const f = { ...initialForm('ravi', S, TODAY), keptNamed: true };
    expect(valuesOf(f, TODAY, false)).toMatchObject({ lab: null, doctor: null, docType: 'lab_report', docDate: '2019-03-05' });
    expect(valuesOf(f, TODAY, true)).toMatchObject({ lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer' });
  });
});
