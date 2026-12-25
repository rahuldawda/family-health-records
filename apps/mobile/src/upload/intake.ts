// S5-A7 (security R2, R3, R4, R6): the JavaScript half of the intake. The picked `content://` URI is handed to our own native method (copyIntake: a stream copy into files/inbox under a random name,
// the cap counted while copying, the type judged from the first bytes), and every copy is removed at the end of the job. Plain TypeScript with no native import, so it runs under Vitest; the native side
// is a port (nativeIntake.ts wires it). Nothing is logged here, and neither the URI, a path, a name nor the text of an error leaves this file.
export type IntakeKind = 'pdf' | 'jpeg' | 'png' | 'webp';
export type IntakeRefusal = 'too_large' | 'unreadable' | 'unsupported_type' | 'heic';
export type NativeCopy = { ok: true; path: string; size: number; kind: IntakeKind } | { ok: false; code: IntakeRefusal };
export interface IntakeNative {
  copyIntake(uri: string, maxBytes: number): Promise<NativeCopy>;
  readInbox(path: string): Promise<Uint8Array>;
  removeInbox(path: string): Promise<void>;
  sweepInbox(): Promise<void>;
  /** Lossless WebP to PNG inside files/inbox (Android's decoder): the WebP copy is removed, the PNG has a new random name and the cap applies to it. When absent, a WebP stays a WebP. */
  webpToPng?(path: string, maxBytes: number): Promise<{ ok: true; path: string; size: number } | { ok: false; code: 'too_large' | 'unreadable' | 'unsupported_type' }>;
}
export interface IntakeFile { type: string; size: number; read(): Promise<Uint8Array> }
export type IntakeAnswer = { ok: true; file: IntakeFile; discard(): Promise<void> } | { ok: false; code: IntakeRefusal };
export interface Intake {
  copy(uri: string, cap: number | null): Promise<IntakeAnswer>;
  endJob(): Promise<void>;
  sweep(): Promise<void>;
  pending(): number;
  /** `file://` + the private path of a copy this intake made, for drawing the page from our own folder (PageImage); null for any other object. The answer of `copy` itself holds no path. */
  srcOf(file: IntakeFile): string | null;
}

const TYPE_OF: Record<IntakeKind, string> = { pdf: 'application/pdf', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const REFUSALS: readonly string[] = ['too_large', 'unreadable', 'unsupported_type', 'heic'];
const UNREADABLE: IntakeAnswer = { ok: false, code: 'unreadable' };

/** The authority of a `content://` URI, in lower case without user or port; null for any other text. */
function authorityOf(uri: unknown): string | null {
  if (typeof uri !== 'string' || !uri.startsWith('content://')) return null;
  const rest = uri.slice('content://'.length);
  const end = rest.search(/[/?#]/);
  let a = end < 0 ? rest : rest.slice(0, end);
  a = a.slice(a.lastIndexOf('@') + 1).replace(/:\d*$/, '').toLowerCase();
  return a === '' ? null : a;
}

export function createIntake(o: { native: IntakeNative; /** The running app's own id; null when it cannot be read, and then nothing is copied: our own files could not be told apart. */ packageName: string | null; maxInputBytes: number }): Intake {
  const { native } = o;
  const own = o.packageName?.toLowerCase() ?? null;
  const held = new Set<string>();
  const paths = new WeakMap<IntakeFile, string>();
  const removeOne = async (path: string): Promise<void> => {
    try { await native.removeInbox(path); held.delete(path); } catch { /* stays held: the next endJob tries again */ }
  };
  return {
    async copy(uri: string, cap: number | null): Promise<IntakeAnswer> {
      const authority = authorityOf(uri);
      if (own === null || authority === null || authority === own || authority.startsWith(`${own}.`)) return UNREADABLE;
      const max = cap === null || !Number.isFinite(cap) ? o.maxInputBytes : Math.min(Math.max(1, Math.floor(cap)), o.maxInputBytes);
      let r: unknown;
      try { r = await native.copyIntake(uri, max); } catch { return UNREADABLE; }
      const a = r as Partial<{ ok: unknown; code: unknown; path: unknown; size: unknown; kind: unknown }> | null;
      if (typeof a !== 'object' || a === null) return UNREADABLE;
      if (a.ok === false) return typeof a.code === 'string' && REFUSALS.includes(a.code) ? { ok: false, code: a.code as IntakeRefusal } : UNREADABLE;
      if (a.ok !== true || typeof a.path !== 'string' || typeof a.size !== 'number' || !Number.isFinite(a.size) || a.size < 0 || typeof a.kind !== 'string' || !Object.hasOwn(TYPE_OF, a.kind)) return UNREADABLE;
      let path = a.path; let size = a.size; let kind = a.kind as IntakeKind;
      // a WebP becomes a PNG at once (lossless), so nothing after this has to read WebP; the PNG is the copy this job holds
      if (kind === 'webp' && native.webpToPng) {
        let w: unknown;
        try { w = await native.webpToPng(path, max); } catch { w = null; }
        const q = w as Partial<{ ok: unknown; code: unknown; path: unknown; size: unknown }> | null;
        if (typeof q === 'object' && q !== null && q.ok === true && typeof q.path === 'string' && typeof q.size === 'number' && Number.isFinite(q.size) && q.size >= 0) { path = q.path; size = q.size; kind = 'png'; }
        else { try { await native.removeInbox(path); } catch { /* the sweep takes it */ } return typeof q === 'object' && q !== null && q.ok === false && (q.code === 'too_large' || q.code === 'unsupported_type') ? { ok: false, code: q.code } : UNREADABLE; }
      }
      const type = TYPE_OF[kind];
      held.add(path);
      const file: IntakeFile = { type, size, read: () => native.readInbox(path) };
      paths.set(file, path);
      return { ok: true, file, discard: () => removeOne(path) };
    },
    async endJob(): Promise<void> { for (const p of [...held]) await removeOne(p); },
    async sweep(): Promise<void> { try { await native.sweepInbox(); held.clear(); } catch { /* nothing to sweep */ } },
    pending: () => held.size,
    srcOf: (file) => { const p = paths.get(file); return p === undefined ? null : `file://${p}`; },
  };
}

/** Runs one job and ends it (every copy removed) after success, after a throw and after a cancel. The answer or the very error comes back. */
export async function withIntake<T>(intake: Intake, run: () => Promise<T>): Promise<T> {
  try { return await run(); } finally { await intake.endJob(); }
}

export type CopiedFile = Extract<IntakeAnswer, { ok: true }>;
/**
 * Copies several picks, one by one, against ONE total cap (security L-A7-2): each copy gets only what is left of the cap, a running total is kept, and as soon as a copy is refused or the total would pass the cap every
 * copy made so far in this call is removed and the refusal is returned, so many photos can never fill the phone before the check. `already` is the size of the copies held before this call.
 */
export async function copyMany(intake: Intake, uris: readonly string[], cap: number | null, already = 0): Promise<{ ok: true; copies: CopiedFile[] } | { ok: false; code: IntakeRefusal }> {
  const made: CopiedFile[] = []; let total = already;
  const undo = async () => { for (const m of made) await m.discard(); };
  for (const uri of uris) {
    const left = cap === null ? null : cap - total;
    if (left !== null && left < 1) { await undo(); return { ok: false, code: 'too_large' }; }
    const a = await intake.copy(uri, left);
    if (!a.ok) { await undo(); return { ok: false, code: a.code }; }
    made.push(a); total += a.file.size;
    if (cap !== null && total > cap) { await undo(); return { ok: false, code: 'too_large' }; }
  }
  return { ok: true, copies: made };
}
