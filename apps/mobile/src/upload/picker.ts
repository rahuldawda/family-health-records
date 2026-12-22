// S5-A7 (security R1, R2): the system document picker, called so that it copies nothing: `copyToCacheDirectory: false` gives only the content:// URIs (the picker's own copy has no size limit, is named from the
// display name and is never deleted). The URIs go to the intake (intake.ts). A name, a MIME type and a size of the picker are dropped here and never read again. Plain TypeScript: the picker is a port.
import type { ScreenName } from '../secure-screens.ts';

export const PICKER_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'] as const;
export const PICKER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface PickerPort { getDocumentAsync(o: { type: string[]; multiple: boolean; copyToCacheDirectory: false }): Promise<unknown> }
export type Picked = { ok: true; uris: string[] } | { ok: false; cancelled: true } | { ok: false; code: 'unreadable' };

/** One file (kind 'file') or several photos (kind 'photos'). A cancelled picker, or one that gave nothing, is `cancelled`; anything unexpected is `unreadable`, with nothing logged. */
export async function pickFiles(port: PickerPort, kind: 'file' | 'photos'): Promise<Picked> {
  try {
    const r = (await port.getDocumentAsync({ type: [...(kind === 'photos' ? PICKER_PHOTO_TYPES : PICKER_FILE_TYPES)], multiple: kind === 'photos', copyToCacheDirectory: false })) as { canceled?: unknown; assets?: unknown } | null;
    if (typeof r !== 'object' || r === null || typeof r.canceled !== 'boolean') return { ok: false, code: 'unreadable' };
    if (r.canceled) return { ok: false, cancelled: true };
    if (!Array.isArray(r.assets)) return { ok: false, code: 'unreadable' };
    if (r.assets.length === 0) return { ok: false, cancelled: true };
    const uris = r.assets.map((a) => (typeof a === 'object' && a !== null ? (a as { uri?: unknown }).uri : undefined));
    if (uris.some((u) => typeof u !== 'string' || u === '')) return { ok: false, code: 'unreadable' };
    return { ok: true, uris: kind === 'file' ? [uris[0] as string] : (uris as string[]) };
  } catch {
    return { ok: false, code: 'unreadable' };
  }
}

/** Back from the picker: the lock first (the app was in the background and may have locked), then a cancel, then on with the job. */
export function afterPicker(o: { locked: boolean; picked: Picked }): { next: 'lock' | 'cancelled' | 'continue' } {
  if (o.locked) return { next: 'lock' };
  if (!o.picked.ok && 'cancelled' in o.picked) return { next: 'cancelled' };
  return { next: 'continue' };
}

export type UploadPhase = 'choose' | 'person' | 'pages' | 'working' | 'review' | 'saved' | 'refused';
const SCREEN: Record<UploadPhase, ScreenName> = { choose: 'addReport', person: 'whoIsThisFor', pages: 'yourPages', working: 'gettingReady', review: 'checkBeforeSaving', saved: 'saved', refused: 'addReport' };
export function uploadScreenFor(phase: UploadPhase): ScreenName {
  if (!Object.hasOwn(SCREEN, phase)) throw new Error('unknown phase');
  return SCREEN[phase];
}
