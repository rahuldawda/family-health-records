// STORY-087 test world (qa-lead): a family as the owner's RLS reads would return it, fake ports that record what the export does, and a reader for the archive it writes.
// Synthetic people and values only. Contract: docs/testing/s4/S4-9.md. The module under test is packages/core/src/export/index.ts.

export type Role = 'owner' | 'caregiver' | 'member' | 'viewer';
export const ID = (kind: string, n: number) => `${kind}000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
// accounts
export const A = { owner: ID('a1', 1), caregiver: ID('a2', 2), member: ID('a3', 3), viewer: ID('a4', 4), other: ID('a5', 5) };
// profiles: P_O, P_C, P_M, P_V, P_X (managed), and P_2 in another family
export const P = { owner: ID('c1', 1), caregiver: ID('c2', 2), member: ID('c3', 3), viewer: ID('c4', 4), managed: ID('c7', 7), other: ID('c5', 5) };
export const G1 = ID('b1', 1);
export const G2 = ID('b2', 2);

export interface DocRow { id: string; profile_id: string; uploaded_by: string | null; doc_type: string; doc_date: string | null; lab_or_hospital: string | null; doctor: string | null;
  mime_type: string; size_bytes: number; deleted_at: string | null; status: string; storage_provider: 'r2' | 'b2'; object_key: string; sha256: string }
export interface ValueRow { id: string; document_id: string | null; profile_id: string; raw_text: string; marker_code: string | null; value_original: string | null; verification_status: string; source_deleted: boolean }
export interface ProfileRow { id: string; group_id: string; account_id: string | null; full_name: string; date_of_birth: string | null; managed_by: string | null }
export interface ActivityRow { id: string; group_id: string; actor_account_id: string | null; action: string; at: string; profile_id: string | null; document_id: string | null; target_account_id: string | null }

export const NAMES: Record<string, string> = {
  [P.owner]: 'Olive Owner', [P.caregiver]: 'Carol Caregiver', [P.member]: 'Mina Member', [P.viewer]: 'Vik Viewer', [P.managed]: 'Xavier Xtra', [P.other]: 'Ola Outsider',
};
const doc = (n: number, profile: string, by: string | null, o: Partial<DocRow> = {}): DocRow => ({
  id: ID('d0', n), profile_id: profile, uploaded_by: by, doc_type: 'lab_report', doc_date: '2026-11-20', lab_or_hospital: `Synthetic Lab ${n}`, doctor: `Dr Synthetic ${n}`, mime_type: 'application/pdf',
  size_bytes: 100 + n, deleted_at: null, status: 'ready', storage_provider: 'r2', object_key: ID('e0', n), sha256: String(n).repeat(64).slice(0, 64), ...o,
});
const val = (n: number, d: DocRow, o: Partial<ValueRow> = {}): ValueRow => ({
  id: ID('f0', n), document_id: d.id, profile_id: d.profile_id, raw_text: `Synthetic LDL ${100 + n}`, marker_code: '13457-7', value_original: String(100 + n), verification_status: 'confirmed', source_deleted: false, ...o,
});

export function buildWorld() {
  const profiles: ProfileRow[] = [
    { id: P.owner, group_id: G1, account_id: A.owner, full_name: NAMES[P.owner]!, date_of_birth: '1975-04-01', managed_by: null },
    { id: P.caregiver, group_id: G1, account_id: A.caregiver, full_name: NAMES[P.caregiver]!, date_of_birth: '1980-05-02', managed_by: null },
    { id: P.member, group_id: G1, account_id: A.member, full_name: NAMES[P.member]!, date_of_birth: '1985-06-03', managed_by: null },
    { id: P.viewer, group_id: G1, account_id: A.viewer, full_name: NAMES[P.viewer]!, date_of_birth: '1990-07-04', managed_by: null },
    { id: P.managed, group_id: G1, account_id: null, full_name: NAMES[P.managed]!, date_of_birth: '1950-03-12', managed_by: A.caregiver },
  ];
  const docs: DocRow[] = [
    doc(1, P.member, A.member),                 // D_M_M  own document, own upload
    doc(2, P.member, A.caregiver),              // D_M_C  on M's profile, uploaded by C
    doc(3, P.managed, A.member),                // D_X_M  uploaded BY M for another person
    doc(4, P.managed, A.caregiver),             // D_X_C  another person's, not M's
    doc(5, P.owner, A.owner),                   // D_O_O
    doc(6, P.member, A.member, { deleted_at: '2026-12-10T10:00:00Z' }), // trashed own document
    doc(7, P.member, A.member, { mime_type: 'image/jpeg' }),
  ];
  const values: ValueRow[] = [
    val(1, docs[0]!), val(2, docs[0]!, { verification_status: 'auto_accepted' }), val(3, docs[1]!), val(4, docs[3]!), val(5, docs[4]!),
    val(6, docs[5]!, { source_deleted: true }),
    { ...val(7, docs[0]!), document_id: null, source_deleted: true, raw_text: 'Synthetic kept value' },   // survived a purge, on P_M
  ];
  const at = (d: number) => `2026-12-${String(d).padStart(2, '0')}T10:00:00Z`;
  const activity: ActivityRow[] = [
    { id: ID('a9', 1), group_id: G1, actor_account_id: A.member, action: 'upload', at: at(1), profile_id: P.member, document_id: docs[0]!.id, target_account_id: null },
    { id: ID('a9', 2), group_id: G1, actor_account_id: A.member, action: 'view', at: at(2), profile_id: P.managed, document_id: docs[3]!.id, target_account_id: null },
    { id: ID('a9', 3), group_id: G1, actor_account_id: A.caregiver, action: 'upload', at: at(3), profile_id: P.member, document_id: docs[1]!.id, target_account_id: null },
    { id: ID('a9', 4), group_id: G1, actor_account_id: A.owner, action: 'role_change', at: at(4), profile_id: null, document_id: null, target_account_id: A.member },
    { id: ID('a9', 5), group_id: G1, actor_account_id: null, action: 'purge', at: at(5), profile_id: P.member, document_id: ID('d0', 99), target_account_id: null },
  ];
  // another family: must never reach the archive, even if a port returned it by mistake
  const foreign = {
    profile: { id: P.other, group_id: G2, account_id: A.other, full_name: NAMES[P.other]!, date_of_birth: '1970-08-05', managed_by: null } as ProfileRow,
    doc: doc(50, P.other, A.other), value: val(50, doc(50, P.other, A.other)),
    activity: { id: ID('a9', 50), group_id: G2, actor_account_id: A.other, action: 'upload', at: at(6), profile_id: P.other, document_id: ID('d0', 50), target_account_id: null } as ActivityRow,
  };
  return { profiles, docs, values, activity, foreign };
}
export type World = ReturnType<typeof buildWorld>;

const ACCOUNTS: Record<string, { display_name: string; email: string }> = {
  [A.owner]: { display_name: 'Olive Owner', email: 'o@example.test' }, [A.caregiver]: { display_name: 'Carol Caregiver', email: 'c@example.test' },
  [A.member]: { display_name: 'Mina Member', email: 'm@example.test' }, [A.viewer]: { display_name: 'Vik Viewer', email: 'v@example.test' },
};
export const roleOf = (account: string): Role => (account === A.owner ? 'owner' : account === A.caregiver ? 'caregiver' : account === A.viewer ? 'viewer' : 'member');
export const ownProfileOf = (account: string) => ({ [A.owner]: P.owner, [A.caregiver]: P.caregiver, [A.member]: P.member, [A.viewer]: P.viewer }[account]!);

export interface Trace { events: string[]; maxOpen: number; open: number; written: { path: string; bytes: number; text?: string }[]; progress: { done: number; total: number }[]; recorded: string[]; logs: { event: string; fields: Record<string, unknown> }[]; closed: boolean; aborted: boolean }

export interface PortOptions {
  /** what the source returns for lists, as RLS would for that account: by default the whole family (the owner's view) or what the role can see */
  leakForeign?: boolean;
  failFiles?: Set<string>;           // document ids whose file cannot be fetched
  offline?: boolean;                 // every source call throws TypeError('Failed to fetch')
  chunkCount?: number; chunkBytes?: number;
  recordFails?: boolean;
  extraDocs?: DocRow[];
}

/** Ports for `runExport`, as the account would have them. A file's bytes are `file:<document id>:<n>` per chunk, made lazily, so streaming can be seen. */
export function makePorts(w: World, account: string, o: PortOptions = {}) {
  const trace: Trace = { events: [], maxOpen: 0, open: 0, written: [], progress: [], recorded: [], logs: [], closed: false, aborted: false };
  const net = async () => { if (o.offline) throw new TypeError('Failed to fetch'); };
  const everyone = roleOf(account) === 'owner' || roleOf(account) === 'caregiver' || roleOf(account) === 'member' || roleOf(account) === 'viewer'; // all roles read the family
  const docs = [...w.docs, ...(o.extraDocs ?? []), ...(o.leakForeign ? [w.foreign.doc] : [])];
  const enc = new TextEncoder();
  let produced = 0; let consumed = 0; let maxLag = 0;
  const source = {
    me: async () => { await net(); trace.events.push('me'); return { accountId: account, role: roleOf(account), groupId: G1, ownProfileId: ownProfileOf(account), displayName: ACCOUNTS[account]!.display_name, email: ACCOUNTS[account]!.email }; },
    profiles: async () => { await net(); trace.events.push('profiles'); return everyone ? [...w.profiles, ...(o.leakForeign ? [w.foreign.profile] : [])] : []; },
    documents: async () => { await net(); trace.events.push('documents'); return docs; },
    labValues: async () => { await net(); trace.events.push('labValues'); return [...w.values, ...(o.leakForeign ? [w.foreign.value] : [])]; },
    activity: async () => { await net(); trace.events.push('activity'); return [...w.activity, ...(o.leakForeign ? [w.foreign.activity] : [])]; },
    fileLink: async (documentId: string) => { trace.events.push(`link:${documentId.slice(-3)}`); return o.failFiles?.has(documentId) ? null : `https://files.example.test/${documentId}`; },
  };
  async function* chunks(id: string): AsyncGenerator<Uint8Array> {
    const n = o.chunkCount ?? 2;
    for (let i = 0; i < n; i++) {
      produced += 1; maxLag = Math.max(maxLag, produced - consumed);
      yield o.chunkBytes ? new Uint8Array(o.chunkBytes).fill(7) : enc.encode(`file:${id}:${i};`);
    }
  }
  const openFile = async (url: string) => {
    const id = url.split('/').pop()!;
    trace.events.push(`open:${id.slice(-3)}`);
    trace.open += 1; trace.maxOpen = Math.max(trace.maxOpen, trace.open);
    if (o.failFiles?.has(id)) { trace.open -= 1; throw new Error('download failed'); }
    const it = chunks(id);
    return { [Symbol.asyncIterator]: () => ({ next: async () => { const r = await it.next(); if (r.done) trace.open -= 1; return r; }, return: async () => { trace.open -= 1; return { done: true as const, value: undefined }; } }) } as AsyncIterable<Uint8Array>;
  };
  const writer = {
    add: async (path: string, data: Uint8Array | AsyncIterable<Uint8Array>) => {
      let bytes = 0; const parts: Uint8Array[] = [];
      if (data instanceof Uint8Array) { bytes = data.length; parts.push(data); } else { for await (const c of data) { consumed += 1; bytes += c.length; if (bytes < 4096) parts.push(c); } }
      trace.events.push(`add:${path}`);
      trace.written.push({ path, bytes, text: bytes < 4096 ? new TextDecoder().decode(concat(parts)) : undefined });
    },
    close: async () => { trace.closed = true; trace.events.push('close'); },
    abort: async () => { trace.aborted = true; },
  };
  const ports = {
    source, writer, openFile,
    onProgress: (p: { done: number; total: number }) => { trace.progress.push({ ...p }); },
    recordExport: async (scope: string) => { if (o.recordFails) throw new Error('log failed'); trace.recorded.push(scope); trace.events.push('record'); },
    log: (event: string, fields: Record<string, unknown> = {}) => { trace.logs.push({ event, fields }); },
    now: () => new Date('2026-12-20T12:00:00Z'),
  };
  return { ports, trace, lag: () => maxLag };
}
function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out;
}
export const jsonAt = (t: Trace, path: string): any => { const e = t.written.find((x) => x.path === path); if (!e) throw new Error(`no ${path} in the archive; has ${t.written.map((x) => x.path).join(', ')}`); return JSON.parse(e.text ?? '[]'); };
export const paths = (t: Trace) => t.written.map((w) => w.path);
