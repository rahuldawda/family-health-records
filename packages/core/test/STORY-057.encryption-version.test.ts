// STORY-057 AC5 (S5-A6): the shared Document type carries encryptionVersion as a required number, and the document reader refuses a version it does not know (anything but 0 in the MVP) with a clear "update the app"
// message instead of showing garbage. Module under test: packages/core/src/extraction/document.ts, exported from @fhr/core
//   type Document = { id, profileId, uploadedBy: string | null, docType, docDate: string | null, labOrHospital: string | null, doctor: string | null, labels: string[], isHandwritten: boolean, sha256, mimeType,
//                     sizeBytes: number, pageCount: number | null, removedPageCount: number, status: 'uploading' | 'ready', encryptionVersion: number, createdAt: string, deletedAt: string | null }
//   readDocument(row: unknown) -> { ok: true, document: Document } | { ok: false, code: 'update_app' | 'invalid', messageKey?: 'document.updateApp' }
//     row: one row of the documents table as the apps read it (snake_case columns of the slice 4 migration). encryption_version must be exactly the number 0: any other number, a missing or null value, text, or a
//     number that is not an integer gives { ok: false, code: 'update_app', messageKey: 'document.updateApp' } and NO field of the row (not even the id) in the answer. A row that is not an object, or that lacks
//     a required column, is { ok: false, code: 'invalid' }. `labels` is read through the system list: only 'not_optimised' survives; anything else is dropped (the database never stores another word, and a derived label is added by the screen).
// Synthetic rows only. Contract: docs/testing/s5/S5-A6.md.
import { describe, expect, it } from 'vitest';
import { readDocument } from '../src/extraction/document.ts';

const row = (over: Record<string, unknown> = {}) => ({
  id: 'doc-1', profile_id: 'profile-1', uploaded_by: 'account-1', doc_type: 'lab_report', doc_date: '2026-06-14', lab_or_hospital: 'Synthetic Lab', doctor: 'Dr Synthetic', labels: ['not_optimised'], is_handwritten: false,
  sha256: 'a'.repeat(64), mime_type: 'application/pdf', size_bytes: 1234, page_count: 3, removed_page_count: 2, status: 'ready', encryption_version: 0, created_at: '2026-12-22T09:00:00Z', deleted_at: null, ...over,
});

describe('STORY-057 AC5 the version this app can read', () => {
  it('STORY-057 AC5 version 0 is read, and the document carries encryptionVersion as the number 0', () => {
    const r = readDocument(row()); expect(r.ok).toBe(true); if (r.ok) { expect(r.document.encryptionVersion).toBe(0); expect(typeof r.document.encryptionVersion).toBe('number'); }
  });
  it('STORY-057 AC5 every field is read through: ids, uploader, profile, the type, date, lab, doctor, flags and counts', () => {
    const r = readDocument(row());
    expect(r).toEqual({ ok: true, document: { id: 'doc-1', profileId: 'profile-1', uploadedBy: 'account-1', docType: 'lab_report', docDate: '2026-06-14', labOrHospital: 'Synthetic Lab', doctor: 'Dr Synthetic', labels: ['not_optimised'], isHandwritten: false,
      sha256: 'a'.repeat(64), mimeType: 'application/pdf', sizeBytes: 1234, pageCount: 3, removedPageCount: 2, status: 'ready', encryptionVersion: 0, createdAt: '2026-12-22T09:00:00Z', deletedAt: null } });
  });
  it.each([1, 2, 99, -1, 0.5, NaN, Infinity, '0', '1', null, undefined, true, [0], {}])('STORY-057 AC5 encryption_version %j is a version this app does not know: "update the app", and no field of the row comes back', (v) => {
    const r = readDocument(row({ encryption_version: v })); expect(r).toEqual({ ok: false, code: 'update_app', messageKey: 'document.updateApp' }); expect(JSON.stringify(r)).not.toMatch(/doc-1|profile-1|Synthetic|a{64}/);
  });
  it('STORY-057 AC5 a row with no encryption_version column at all is refused the same way, never read as 0', () => {
    const { encryption_version: _e, ...rest } = row(); void _e; expect(readDocument(rest)).toEqual({ ok: false, code: 'update_app', messageKey: 'document.updateApp' });
  });
  it.each([null, undefined, 'a row', 5, [], true])('STORY-057 AC5 %j is not a row: invalid, without throwing', (x) => {
    expect(() => readDocument(x)).not.toThrow(); expect(readDocument(x)).toEqual({ ok: false, code: 'invalid' });
  });
  it.each(['id', 'profile_id', 'sha256', 'mime_type', 'size_bytes', 'status'])('STORY-057 AC5 a row without %s is invalid', (col) => {
    const r = row(); delete (r as Record<string, unknown>)[col]; expect(readDocument(r)).toEqual({ ok: false, code: 'invalid' });
  });
  it('STORY-057 AC5 the labels are the system list only: another word in the row is dropped, a repeat is read once', () => {
    const r = readDocument(row({ labels: ['not_optimised', 'handwritten', 'free text', 'not_optimised'] })); expect(r.ok && r.document.labels).toEqual(['not_optimised']);
    expect((readDocument(row({ labels: 'not_optimised' })) as { document?: { labels: string[] } }).document?.labels ?? []).toEqual([]);
  });
  it('STORY-057 AC5 a former member (uploaded_by null) and a document with no counts yet are read', () => {
    const r = readDocument(row({ uploaded_by: null, page_count: null, removed_page_count: 0, doc_date: null, lab_or_hospital: null, doctor: null }));
    expect(r.ok && r.document).toMatchObject({ uploadedBy: null, pageCount: null, removedPageCount: 0, docDate: null, labOrHospital: null, doctor: null });
  });
});
