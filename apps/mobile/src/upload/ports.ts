// S5-A7: the phone's ports for the upload job (packages/core/src/extraction/upload-job.ts), over the S5-A5 engines. The strip and the page removal run on the app's own temporary copy of the bytes (`engine-*`, removed at once);
// the clean of a photo is the web's `cleanImageBytes`; the one PUT goes from the app to the storage origin with no SDK. Plain TypeScript: everything native is given in `deps`. Nothing here holds a name or a URI, and a
// failure is one registered line with a code.
import { classifyPages, cleanImageBytes, evidenceOf, jpegOrientation, log, onSuggestFailure, pageTextsOfYielding, paintsPicture, parseRemovalThresholds, planRemoval, removalThresholds, type FamilyApi, type RemovalThresholds, type PhotoPorts, type UploadPorts } from '@fhr/core';
import { graphicsAreaFractions, pageImages, pdfMetadata } from '@fhr/core/pdf/graphics';
import { blankPages } from '@fhr/core/pdf/blank';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';
import { buildPhotoPdf, rotationOf } from './pdf-builder.ts';

export interface PhoneEngines {
  /** Strip (and keep only `keepPages`, 1-based, when given) the active content of a PDF given as a path of the app's own temporary copy. */
  prepare(path: string, opts?: { keepPages?: number[] }): Promise<{ ok: true; bytes: Uint8Array; pageCount: number } | { ok: false; reason: string }>;
  /** STORY-126: a cleaned PDF made smaller; a test's engines may leave it out. */
  shrink?(cleaned: Uint8Array): Promise<{ ok: true; bytes: Uint8Array; pageCount: number; notOptimised?: true } | { ok: false; reason: string; notOptimised?: true }>;
  positioned(path: string): Promise<{ page: number; width: number; height: number; items: { text: string; x: number; y: number; w: number; h: number }[] }[]>;
}
export interface PhoneDeps {
  api: FamilyApi;
  token: () => Promise<string | null>;
  engines: PhoneEngines;
  writeTemp(bytes: Uint8Array): Promise<{ path: string; remove(): Promise<void> }>;
  digest(bytes: Uint8Array): Promise<string>;
  put(url: string, headers: Record<string, string>, bytes: Uint8Array): Promise<boolean>;
}

/** The cap while no server cap is known (TL-7, provisional): the engines' own input limit, so a file is never read whole before it is known to fit. */
export const PHONE_CAP = DEFAULT_LIMITS.maxInputBytes;

/** The shipped thresholds are in packages/core/src/extraction/thresholds.json. Only the E2E build (EXPO_PUBLIC_E2E_STANDIN=1) may carry its own in EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS: Metro
 *  inlines both literals, so a release build has neither the branch nor the name (the release artefact scan looks for E2E_REMOVAL_THRESHOLDS). */
export function activeThresholds(): RemovalThresholds {
  if (process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && typeof process.env.EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS === 'string') {
    try { return parseRemovalThresholds({ removal: JSON.parse(process.env.EXPO_PUBLIC_E2E_REMOVAL_THRESHOLDS) }); } catch { /* unreadable: the shipped ones */ }
  }
  return removalThresholds;
}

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

/** One line for the step of the save that failed, with the class of the failure and nothing else: never a URL, a name, a body or a status text (STORY-096). Written with literals so the registry rule can check each. */
export type SaveStep = 'create_failed' | 'create_network' | 'pages_failed' | 'pages_network' | 'values_failed' | 'values_network' | 'put_network' | 'put_http_4xx' | 'put_http_5xx' | 'put_http_other' | 'complete_invalid' | 'complete_failed' | 'complete_network';
export function logSaveStep(step: SaveStep): void {
  switch (step) {
    case 'create_failed': log('upload_failed', { errorCode: 'upload_create_failed' }); break;
    case 'create_network': log('upload_failed', { errorCode: 'upload_create_network' }); break;
    case 'pages_failed': log('upload_failed', { errorCode: 'upload_pages_failed' }); break;
    case 'pages_network': log('upload_failed', { errorCode: 'upload_pages_network' }); break;
    case 'values_failed': log('upload_failed', { errorCode: 'upload_values_failed' }); break;
    case 'values_network': log('upload_failed', { errorCode: 'upload_values_network' }); break;
    case 'put_network': log('upload_failed', { errorCode: 'upload_put_network' }); break;
    case 'put_http_4xx': log('upload_failed', { errorCode: 'upload_put_http_4xx' }); break;
    case 'put_http_5xx': log('upload_failed', { errorCode: 'upload_put_http_5xx' }); break;
    case 'put_http_other': log('upload_failed', { errorCode: 'upload_put_http_other' }); break;
    case 'complete_invalid': log('upload_failed', { errorCode: 'upload_complete_invalid' }); break;
    case 'complete_failed': log('upload_failed', { errorCode: 'upload_complete_failed' }); break;
    case 'complete_network': log('upload_failed', { errorCode: 'upload_complete_network' }); break;
  }
}
const networkOrNot = (e: unknown, network: SaveStep, other: SaveStep): SaveStep => (e instanceof TypeError ? network : other);
/** The class of an HTTP status, as a step. */
export const putStepOf = (status: number): SaveStep => (status >= 400 && status < 500 ? 'put_http_4xx' : status >= 500 ? 'put_http_5xx' : 'put_http_other');

/** The engines work on a temporary copy of the bytes, removed whatever happens. */
async function withTemp<T>(deps: PhoneDeps, bytes: Uint8Array, run: (path: string) => Promise<T>): Promise<T> {
  const temp = await deps.writeTemp(bytes);
  try { return await run(temp.path); } finally { await temp.remove().catch(() => undefined); }
}

export interface PhoneUpload {
  ports: UploadPorts;
  /** Hands over, once, the text of the kept pages for the on-device suggestions of UP-7 (S5-A8) and forgets it: never stored, logged or sent from here. */
  takeTexts(): string[];
  /** The ports of `assemblePhotos`: the same clean as a single photo, and the PDF builder that keeps each photo's turn. */
  photoPorts(maxPages: number): PhotoPorts;
}

/** The suggesters say only the code `suggest.failed`, with no data, when they fail or hit a limit (security MUST 2.3); this writes that one registered line. Registered once. */
let registered = false;
export function registerSuggestLogging(): void {
  if (registered) return;
  registered = true;
  onSuggestFailure(() => { log('suggest.failed'); });
}

export function phoneUpload(deps: PhoneDeps): PhoneUpload {
  registerSuggestLogging();
  let held: string[] = [];
  let kept: { bytes: Uint8Array; pages: Awaited<ReturnType<PhoneEngines['positioned']>> } | null = null; // the stored copy's pages, from pageTexts to layouts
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
      async optimise(cleaned, picked) {
        // STORY-007: only a page proven blank, in the file as picked, is removed
        return withTemp(deps, cleaned, async (path) => {
          const pages = await deps.engines.positioned(path);
          const blank = picked ? await blankPages(picked) : null;
          // "nothing_to_remove" only when every check answered; a check that could not be made is a failure ("Not optimised", OD-013)
          const failed = { ok: false as const, reason: 'unreadable' }; const nothing = { ok: false as const, reason: 'nothing_to_remove' };
          if (!blank?.ok || pages.length === 0 || pages.length !== blank.blank.length) return failed;
          if (!blank.blank.includes(true)) return nothing;
          const hasText = pages.some((p) => p.items.length > 0);
          const cfg = { ...activeThresholds(), blankOnly: true }; // the E2E override cannot turn the other kinds back on
          // second locks, each from another reader: the engine sees no text on the page, nothing is drawn and no picture is painted. What cannot be measured keeps the page
          const area = await graphicsAreaFractions(cleaned);
          const fractions = area.ok && area.fractions.length === pages.length ? area.fractions : null;
          const seenImages = await pageImages(cleaned);
          if (fractions === null || !seenImages.ok || seenImages.pages.length !== pages.length) return failed;
          const pictures = (i: number): boolean | null => paintsPicture(seenImages.pages[i]);
          const evidence = pages.map((p, i) => evidenceOf({ text: { page: p.page, width: p.width, height: p.height, items: p.items }, graphicsAreaFraction: fractions[i] ?? null, inkCoverage: null, textState: hasText ? 'ok' : 'too_little', pictures: pictures(i), provablyBlank: blank.blank[i] === true }));
          const plan = planRemoval(classifyPages(evidence, cfg), cfg);
          if (plan.remove.length === 0) return plan.note === 'no_thresholds' ? failed : nothing;
          const keep = pages.map((p) => p.page).filter((n) => !plan.remove.includes(n));
          const r = await deps.engines.prepare(path, { keepPages: keep });
          return r.ok ? { ok: true as const, bytes: r.bytes, pageCount: r.pageCount, removedPages: plan.remove.length } : { ok: false as const, reason: r.reason };
        });
      },
      ...(deps.engines.shrink ? { shrink: (cleaned: Uint8Array) => deps.engines.shrink!(cleaned) } : {}), // STORY-126
      cleanImage,
      async pageTexts(finalBytes) {
        return withTemp(deps, finalBytes, async (path) => {
          const pages = await deps.engines.positioned(path);
          kept = { bytes: finalBytes, pages };
          held = await pageTextsOfYielding(pages); // yields between pages; lines of each kept page, for the suggestions; the stored text below is unchanged
          return pages.map((p) => p.items.map((i) => i.text).join(' ').replace(/\s+/g, ' ').trim());
        });
      },
      // S5-A12: what the value reader needs. The images and metadata are read from the bytes in memory (no temporary copy); a page whose images cannot be told reports none, so it is not read as born-digital
      async layouts(finalBytes, pickedBytes) {
        const seen = kept !== null && kept.bytes === finalBytes ? kept.pages : await withTemp(deps, finalBytes, (path) => deps.engines.positioned(path));
        kept = null;
        const [images, metadata] = [await pageImages(finalBytes), await pdfMetadata(pickedBytes)];
        return { pages: seen.map((p, i) => ({ ...p, ...(images.ok && images.pages.length === seen.length ? images.pages[i] : null) })), metadata };
      },
    },
    hash: (bytes) => deps.digest(bytes),
    api: {
      // S5-A9: the hashes go in the POST body to our own backend and nowhere else; a failure is "could not check", never "no match"
      findDuplicateDocuments: (hashes) => withToken((t) => deps.api.findDuplicateDocuments(t, hashes)).catch(() => ({ ok: false as const })),
      findSameContentReports: (profileId) => withToken((t) => deps.api.findSameContentReports(t, profileId)).catch(() => ({ ok: false as const })),
      async createUpload(body) {
        try { const r = await withToken((t) => deps.api.createUpload(t, body)); if (!r.ok) logSaveStep('create_failed'); return r; } catch (e) { logSaveStep(networkOrNot(e, 'create_network', 'create_failed')); throw e; }
      },
      async savePages(id, pages) {
        try { const ok = await withToken((t) => deps.api.savePages(t, id, pages)); if (!ok) logSaveStep('pages_failed'); return ok; } catch (e) { logSaveStep(networkOrNot(e, 'pages_network', 'pages_failed')); throw e; }
      },
      async saveValues(rows) {
        try { const r = await withToken((t) => deps.api.saveValues(t, rows)); if (!r.ok) logSaveStep('values_failed'); return r; } catch (e) { logSaveStep(networkOrNot(e, 'values_network', 'values_failed')); throw e; }
      },
      put: (url, headers, bytes) => deps.put(url, headers, bytes), // the step and the class are logged where the status is known (nativeUpload)
      abandonUpload: (id) => withToken((t) => deps.api.abandonUpload(t, id)).catch(() => false),
      async complete(id) {
        try { const r = await withToken((t) => deps.api.completeUpload(t, id)); if (r === 'invalid') logSaveStep('complete_invalid'); else if (r !== 'ready') logSaveStep('complete_failed'); return r; } catch (e) { logSaveStep(networkOrNot(e, 'complete_network', 'complete_failed')); throw e; }
      },
    },
    log: (_event, fields) => { logFailure(fields?.errorCode ?? 'save_failed'); },
  };
  return {
    ports,
    takeTexts: () => { const x = held; held = []; return x; },
    photoPorts: (maxPages) => ({
      limits: { maxUploadBytes: PHONE_CAP, maxPages },
      cleanImage: async (bytes, mime) => { const r = await cleanImage(bytes, mime); return r.ok ? { ok: true, bytes: r.bytes } : { ok: false }; },
      buildPdf: async (images) => buildPhotoPdf(images.map((i) => ({ bytes: i.bytes, mime: i.mime, rotate: turns.get(i.bytes) }))),
    }),
  };
}
