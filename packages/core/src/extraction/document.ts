// STORY-057 AC5 (S5-A6): the shared Document type and the reader of one row of the documents table. A row whose encryption_version is not exactly the number 0 is a version this app cannot read (the version
// the database may carry later, docs/adr/ADR-encryption-readiness.md): the answer says "update the app" and holds no field of the row, so nothing half-readable is drawn. Pure: no clock, no I/O, never throws.
export interface Document {
  id: string; profileId: string; uploadedBy: string | null; docType: string; docDate: string | null; labOrHospital: string | null; doctor: string | null; labels: string[]; isHandwritten: boolean;
  sha256: string; mimeType: string; sizeBytes: number; pageCount: number | null; removedPageCount: number; status: 'uploading' | 'ready'; encryptionVersion: number; createdAt: string; deletedAt: string | null;
}
export type ReadDocument = { ok: true; document: Document } | { ok: false; code: 'update_app'; messageKey: 'document.updateApp' } | { ok: false; code: 'invalid' };

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
/** The only label the database stores (security review S5-A6 R1): anything else is dropped, a repeat is read once. */
const SYSTEM_LABELS = ['not_optimised'] as const;

export function readDocument(row: unknown): ReadDocument {
  if (typeof row !== 'object' || row === null || Array.isArray(row)) return { ok: false, code: 'invalid' };
  const r = row as Record<string, unknown>;
  if (r.encryption_version !== 0) return { ok: false, code: 'update_app', messageKey: 'document.updateApp' };
  const id = str(r.id); const profileId = str(r.profile_id); const sha256 = str(r.sha256); const mimeType = str(r.mime_type); const sizeBytes = num(r.size_bytes);
  if (id === null || profileId === null || sha256 === null || mimeType === null || sizeBytes === null || (r.status !== 'uploading' && r.status !== 'ready')) return { ok: false, code: 'invalid' };
  const labels = Array.isArray(r.labels) ? SYSTEM_LABELS.filter((l) => (r.labels as unknown[]).includes(l)) : [];
  return {
    ok: true,
    document: {
      id, profileId, uploadedBy: str(r.uploaded_by), docType: str(r.doc_type) ?? 'other', docDate: str(r.doc_date), labOrHospital: str(r.lab_or_hospital), doctor: str(r.doctor), labels: [...labels],
      isHandwritten: r.is_handwritten === true, sha256, mimeType, sizeBytes, pageCount: num(r.page_count), removedPageCount: num(r.removed_page_count) ?? 0, status: r.status, encryptionVersion: 0,
      createdAt: str(r.created_at) ?? '', deletedAt: str(r.deleted_at),
    },
  };
}
