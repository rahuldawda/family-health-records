// JS side of the Android intake module (S5-A7, docs/security/S5-A7-plan.md R2): the `native` port of `createIntake` in apps/mobile/src/upload/intake.ts, with the shape the contract (docs/testing/s5/S5-A7.md) fixes:
//   copyIntake(uri, maxBytes) -> { ok: true, path, size, kind: 'pdf' | 'jpeg' | 'png' | 'webp' } | { ok: false, code: 'too_large' | 'unreadable' | 'unsupported_type' | 'heic' }
//   readInbox(path) -> Uint8Array,  removeInbox(path),  sweepInbox()
// Pure (no native import): the port is built over a loader of the raw native module, so it is tested without a device. The answer of copyIntake carries no name and no uri.
import { decodeBase64Async } from '../fhr-pdf/base64.ts';

export type IntakeKind = 'pdf' | 'jpeg' | 'png' | 'webp';
export type IntakeRefusal = 'too_large' | 'unreadable' | 'unsupported_type' | 'heic';
export type CopyIntakeResult = { ok: true; path: string; size: number; kind: IntakeKind } | { ok: false; code: IntakeRefusal };
export interface IntakeNative {
  copyIntake(uri: string, maxBytes: number): Promise<CopyIntakeResult>;
  readInbox(path: string): Promise<Uint8Array>;
  removeInbox(path: string): Promise<void>;
  sweepInbox(): Promise<void>;
}
export interface Raw { copyIntake(uri: string, maxBytes: number): Promise<unknown>; readInbox(path: string): Promise<string>; removeInbox(path: string): Promise<void>; sweepInbox(): Promise<void>; webpToPng?(webpBase64: string): Promise<string> }

const KINDS: readonly string[] = ['pdf', 'jpeg', 'png', 'webp'];
const CODES: readonly string[] = ['too_large', 'unreadable', 'unsupported_type', 'heic'];

/** Only the two documented shapes pass; anything else (and so any stray field, such as a name) is dropped as 'unreadable'. */
export function parseCopyAnswer(a: unknown): CopyIntakeResult {
  const o = a as { ok?: unknown; path?: unknown; size?: unknown; kind?: unknown; code?: unknown } | null;
  if (o && o.ok === true && typeof o.path === 'string' && o.path.startsWith('/') && typeof o.size === 'number' && Number.isInteger(o.size) && o.size > 0 && typeof o.kind === 'string' && KINDS.includes(o.kind)) {
    return { ok: true, path: o.path, size: o.size, kind: o.kind as IntakeKind };
  }
  if (o && o.ok === false && typeof o.code === 'string' && CODES.includes(o.code)) return { ok: false, code: o.code as IntakeRefusal };
  return { ok: false, code: 'unreadable' };
}

/** The port over a loader of the raw module. The module is loaded on first call and cached, so a missing module cannot break startup: the call then rejects, which the intake reads as 'unreadable'. */
export function createFhrIntake(load: () => Raw): IntakeNative {
  let cached: Raw | undefined;
  const raw = (): Raw => (cached ??= load());
  return {
    async copyIntake(uri, maxBytes) { return parseCopyAnswer(await raw().copyIntake(uri, maxBytes)); },
    async readInbox(path) { return decodeBase64Async(await raw().readInbox(path)); },
    removeInbox: (path) => raw().removeInbox(path),
    sweepInbox: () => raw().sweepInbox(),
  };
}

/** WebP to PNG, lossless (S5-A7, decision of the team lead: screenshots are often WebP or PNG with transparency, and a JPEG would be a lossy re-encode). Native name `webpToPng(base64) -> base64` (Android Bitmap decode, then PNG compress); null when it fails. */
export function createWebpToPng(load: () => Raw): (bytes: Uint8Array) => Promise<Uint8Array | null> {
  let cached: Raw | undefined;
  return async (bytes) => {
    try {
      cached ??= load();
      const { encodeBase64Async } = await import('../fhr-pdf/base64.ts');
      const out = await cached.webpToPng?.(await encodeBase64Async(bytes));
      return typeof out === 'string' && out.length > 0 ? await decodeBase64Async(out) : null;
    } catch { return null; }
  };
}
