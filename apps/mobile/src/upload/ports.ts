// S5-A7: the phone's ports for the upload job (packages/core/src/extraction/upload-job.ts), over the S5-A5 engines. The strip and the page removal run on the app's own temporary copy of the bytes (`engine-*`, removed at once);
// the clean of a photo is the web's `cleanImageBytes`; the one PUT goes from the app to the storage origin with no SDK. Plain TypeScript: everything native is given in `deps`. Nothing here holds a name or a URI, and a
// failure is one registered line with a code.
import { classifyPages, cleanImageBytes, evidenceOf, jpegOrientation, log, planRemoval, removalThresholds, type FamilyApi, type PhotoPorts, type UploadPorts } from '@fhr/core';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';
import { buildPhotoPdf, rotationOf } from './pdf-builder.ts';

export interface PhoneEngines {
  /** Strip (and keep only `keepPages`, 1-based, when given) the active content of a PDF given as a path of the app's own temporary copy. */
  prepare(path: string, opts?: { keepPages?: number[] }): Promise<{ ok: true; bytes: Uint8Array; pageCount: number } | { ok: false; reason: string }>;
  positioned(path: string): Promise<{ page: number; width: number; height: number; items: { text: string; x: number; y: number; w: number; h: number }[] }[]>;
}
export interface PhoneDeps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  engines: PhoneEngines;
  writeTemp(bytes: Uint8Array): Promise<{ path: string; remove(): Promise<void> }>;
  digest(bytes: Uint8Array): Promise<string>;
  put(url: string, headers: Record<string, string>, bytes: Uint8Array): Promise<boolean>;
  /** WebP bytes to PNG bytes, lossless (FhrIntake, Android's decoder); null when it cannot. */
  webpToPng(bytes: Uint8Array): Promise<Uint8Array | null>;
}

/** The cap while no server cap is known (TL-7, provisional): the engines' own input limit, so a file is never read whole before it is known to fit. */
export const PHONE_CAP = DEFAULT_LIMITS.maxInputBytes;

/** The one failure line of the upload (STORY-096): an event and a registered code, written with literals so the registry rule can check each. */
function logFailure(code: string): void {
  switch (code) {
    case 'too_large': log('upload_failed', { errorCode: 'too_large' }); break;
    case 'unsupported_type': log('upload_failed', { errorCode: 'unsupported_type' }); break;
    case 'page_too_long': log('upload_failed', { errorCode: 'page_too_long' }); break;
    case 'forbidden': log('upload_failed', { errorCode: 'forbidden' }); break;
    case 'not_found': log('upload_failed', { errorCode: 'not_found' }); break;
    case 'rate_limited': log('upload_failed', { errorCode: 'rate_limited' }); break;
    case 'try_again_later': log('upload_failed', { errorCode: 'try_again_later' }); break;
    case 'offline': log('upload_failed', { errorCode: 'offline' }); break;
    case 'encrypted': log('upload_failed', { errorCode: 'encrypted' }); break;
    case 'too_many_pages': log('upload_failed', { errorCode: 'too_many_pages' }); break;
    case 'too_many_objects': log('upload_failed', { errorCode: 'too_many_objects' }); break;
    case 'timeout': log('upload_failed', { errorCode: 'timeout' }); break;
    case 'verification_failed': log('upload_failed', { errorCode: 'verification_failed' }); break;
    case 'bad_pages': log('upload_failed', { errorCode: 'bad_pages' }); break;
    case 'unreadable': log('upload_failed', { errorCode: 'unreadable' }); break;
    default: log('upload_failed', { errorCode: 'save_failed' });
  }
}

/** The engines work on a temporary copy of the bytes, removed whatever happens. */
async function withTemp<T>(deps: PhoneDeps, bytes: Uint8Array, run: (path: string) => Promise<T>): Promise<T> {
  const temp = await deps.writeTemp(bytes);
  try { return await run(temp.path); } finally { await temp.remove().catch(() => undefined); }
}

export interface PhoneUpload {
  ports: UploadPorts;
  /** The ports of `assemblePhotos`: the same clean as a single photo, and the PDF builder that keeps each photo's turn. */
  photoPorts(maxPages: number): PhotoPorts;
}

export function phoneUpload(deps: PhoneDeps): PhoneUpload {
  // the EXIF turn of a photo is taken off by the clean; it is remembered per cleaned buffer and goes into the PDF as the page turn (the pixels are never redrawn)
  const turns = new WeakMap<Uint8Array, number>();
  const cleanImage: UploadPorts['engines']['cleanImage'] = async (bytes, mime) => {
    const r = cleanImageBytes(bytes, mime);
    if (!r.ok) return { ok: false, reason: 'unreadable' };
    if (mime === 'image/jpeg') { const o = jpegOrientation(bytes); if (o > 1) turns.set(r.bytes, rotationOf(o)); }
    return { ok: true, bytes: r.bytes };
  };
  const withToken = async <T,>(fn: (token: string) => Promise<T>): Promise<T> => {
    const token = await deps.token();
    if (!token) throw new Error('no session');
    return fn(token);
  };
  const ports: UploadPorts = {
    limits: { maxUploadBytes: PHONE_CAP },
    engines: {
      async strip(bytes) {
        const r = await withTemp(deps, bytes, (path) => deps.engines.prepare(path));
        return r.ok ? { ok: true, bytes: r.bytes, pageCount: r.pageCount } : { ok: false, reason: r.reason as never };
      },
      async optimise(cleaned) {
        return withTemp(deps, cleaned, async (path) => {
          const pages = await deps.engines.positioned(path);
          if (pages.length === 0) return { ok: false as const };
          const hasText = pages.some((p) => p.items.length > 0);
          // the phone's service does not measure drawn shapes: the area is unknown (null), which can only remove fewer pages
          const evidence = pages.map((p) => evidenceOf({ text: { page: p.page, width: p.width, height: p.height, items: p.items }, graphicsAreaFraction: null, inkCoverage: null, textState: hasText ? 'ok' : 'too_little' }));
          const plan = planRemoval(classifyPages(evidence, removalThresholds), removalThresholds);
          if (plan.remove.length === 0) return { ok: false as const };
          const keep = pages.map((p) => p.page).filter((n) => !plan.remove.includes(n));
          const r = await deps.engines.prepare(path, { keepPages: keep });
          return r.ok ? { ok: true as const, bytes: r.bytes, pageCount: r.pageCount, removedPages: plan.remove.length } : { ok: false as const, reason: r.reason };
        });
      },
      cleanImage,
      async pageTexts(finalBytes) {
        return withTemp(deps, finalBytes, async (path) => (await deps.engines.positioned(path)).map((p) => p.items.map((i) => i.text).join(' ').replace(/\s+/g, ' ').trim()));
      },
    },
    hash: (bytes) => deps.digest(bytes),
    api: {
      createUpload: (body) => withToken((t) => deps.api.createUpload(t, body)),
      savePages: (id, pages) => withToken((t) => deps.api.savePages(t, id, pages)),
      put: (url, headers, bytes) => deps.put(url, headers, bytes),
      complete: (id) => withToken((t) => deps.api.completeUpload(t, id)),
    },
    log: (_event, fields) => { logFailure(fields?.errorCode ?? 'save_failed'); },
  };
  return {
    ports,
    photoPorts: (maxPages) => ({
      limits: { maxUploadBytes: PHONE_CAP, maxPages },
      cleanImage: async (bytes, mime) => { const r = await cleanImage(bytes, mime); return r.ok ? { ok: true, bytes: r.bytes } : { ok: false }; },
      buildPdf: async (images) => buildPhotoPdf(images.map((i) => ({ bytes: i.bytes, mime: i.mime, rotate: turns.get(i.bytes) })), { webpToPng: deps.webpToPng }),
    }),
  };
}
