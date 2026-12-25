// Slice 4 storage integration helpers (qa-lead): a world with documents on both providers, and thin callers for the three storage functions. Synthetic data only.
// Contract: docs/testing/SLICE4B_ACCEPTANCE.md section S4-7. The functions server must be started with the S3-compatible emulator (MinIO) behind both providers and with
//   R2_BUCKET and B2_DOCS_BUCKET set to two DIFFERENT bucket names, R2_ROUTING_THRESHOLD_BYTES (any value, the tests read it back) and SIGNED_URL_TTL_SECONDS=3 (the expiry test).
// The tests read the same variables from their own environment and throw if one is missing.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { call, readJson, type Actor, type World } from './slice3.ts';
import type { Db } from '../../../../../e2e/support/seed.ts';

export const env = (name: string): string => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} must be set for the storage tests (see helpers/storage.ts)`);
  return v;
};
export const storageEnv = () => ({
  r2Bucket: env('R2_BUCKET'), b2Bucket: env('B2_DOCS_BUCKET'), threshold: Number(env('R2_ROUTING_THRESHOLD_BYTES')), ttl: Number(env('SIGNED_URL_TTL_SECONDS')),
});
export const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

export type UploadReq = { profile_id: string; size: number; sha256: string; source_sha256: string; mime: string };
export const uploadReq = (profile: string, bytes: Buffer = randomBytes(64), mime = 'application/pdf'): UploadReq => ({ profile_id: profile, size: bytes.length, sha256: sha(bytes), source_sha256: sha(randomBytes(16)), mime });
/** n bytes that start like a PDF (`%PDF-`), then random: what complete-upload accepts for a file declared as application/pdf (first-bytes check, ASVS 5.2.2). */
export const pdfBytes = (n: number): Buffer => Buffer.concat([Buffer.from('%PDF-'), randomBytes(n - 5)]);
export const createUpload = (who: Pick<Actor, 'accessToken'> | null, req: Record<string, unknown>) => call('create-upload', who, req);
/** PUTs the bytes to the link of a create-upload answer, with the headers the answer says to send (the link signs content-type and content-length; S4-7 H1). Returns the provider's response. */
export const putFile = (created: Record<string, unknown>, bytes: Buffer) => fetch(String(created.url), { method: 'PUT', body: new Uint8Array(bytes), headers: (created.headers ?? {}) as Record<string, string> });
export const completeUpload = (who: Pick<Actor, 'accessToken'> | null, documentId: unknown) => call('complete-upload', who, { document_id: documentId });
export const signDownload = (who: Pick<Actor, 'accessToken'> | null, documentId: unknown) => call('sign-download', who, { document_id: documentId });
export { readJson };

/** The documents the STORY-063 cells name, on top of a built world: a managed adult P_X with a live consent, D_X_C, D_M_M, D_2 (all ready, on R2) and the profile ids. */
export interface StorageWorld { pO: string; pC: string; pM: string; pV: string; pX: string; pO2: string; dXC: string; dMM: string; d2: string }
export async function seedStorageWorld(db: Db, w: World): Promise<StorageWorld> {
  const own = async (a: Actor) => (await db.rows(`select own_profile_id from public.memberships where account_id = '${a.userId}'`))[0]![0]!;
  const pX = randomUUID();
  await db.exec(`delete from public.documents;
    insert into public.profiles (id, group_id, full_name, date_of_birth, managed_by, relationship) values ('${pX}', '${w.g1}', 'Storage Nani', '1950-03-12', '${w.C.userId}', 'parent');
    insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method) values ('${w.C.userId}', '${pX}', 'managed_adult', 'caregiver_on_behalf', 'managed-7fd51e33', 'oral');`);
  const s: StorageWorld = { pO: await own(w.O), pC: await own(w.C), pM: await own(w.M), pV: await own(w.V), pX, pO2: await own(w.O2), dXC: randomUUID(), dMM: randomUUID(), d2: randomUUID() };
  await seedDoc(db, { id: s.dXC, profile: pX, by: w.C.userId });
  await seedDoc(db, { id: s.dMM, profile: s.pM, by: w.M.userId });
  await seedDoc(db, { id: s.d2, profile: s.pO2, by: w.O2.userId });
  return s;
}
export async function seedDoc(db: Db, o: { id?: string; profile: string; by: string | null; size?: number; provider?: 'r2' | 'b2'; trashed?: boolean; status?: 'ready' | 'uploading' }): Promise<string> {
  const id = o.id ?? randomUUID();
  await db.exec(`insert into public.documents (id, profile_id, uploaded_by, sha256, source_sha256, mime_type, size_bytes, storage_provider, status, deleted_at)
    values ('${id}', '${o.profile}', ${o.by ? `'${o.by}'` : 'null'}, '${sha(randomBytes(8))}', '${sha(randomBytes(8))}', 'application/pdf', ${o.size ?? 100}, '${o.provider ?? 'r2'}', '${o.status ?? 'ready'}', ${o.trashed ? 'now()' : 'null'})`);
  return id;
}
/** The query string parameters of a presigned URL, in lower case, plus its host and path. */
export function parts(url: string) {
  const u = new URL(url);
  const q: Record<string, string> = {};
  for (const [k, v] of u.searchParams) q[k.toLowerCase()] = v;
  return { host: u.host, path: decodeURIComponent(u.pathname), query: q, href: u.href };
}
