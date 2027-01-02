// S5-A6: the browser's ports for the upload job (packages/core/src/extraction/upload-job.ts): the engine workers of S5-A3, the lossless photo clean, the family API and the one PUT to the storage origin.
// Nothing here holds a file name, logs a value, or makes a blob URL.
import { classifyPages, cleanImageBytes, evidenceOf, jpegOrientation, log, onSuggestFailure, pageTextsOfYielding, paintsPicture, parseRemovalThresholds, planRemoval, removalThresholds, type FamilyApi, type RemovalThresholds, type UploadPorts } from '@fhr/core';
import { DEFAULT_LIMITS } from '@fhr/core/pdf/limits';
import { sha256Hex } from '../engines/hasher.ts';
import { analyseFile, optimiseFile, processFile, readBlank, readImages, readTexts, shrinkFile } from '../engines/pipeline.ts';

/** The cap of the test stacks, read only in the E2E build (VITE_E2E_STANDIN=1): a shell that happens to export it cannot change a production build. The production cap is provisional (TL-7); with none, the engine's own input limit applies, so a file is never read whole before it is known to fit. */
export function uploadCap(raw: unknown = import.meta.env.VITE_E2E_STANDIN === '1' ? import.meta.env.VITE_E2E_MAX_UPLOAD_BYTES : undefined): number {
  const n = typeof raw === 'string' ? Number(raw) : NaN;
  return Number.isSafeInteger(n) && n >= 1 ? Math.min(n, DEFAULT_LIMITS.maxInputBytes) : DEFAULT_LIMITS.maxInputBytes;
}

/** The shipped thresholds (packages/core/src/extraction/thresholds.json). The E2E build alone may carry its own in VITE_E2E_REMOVAL_THRESHOLDS; the production build never reads them. */
function thresholds(): RemovalThresholds {
  if (import.meta.env.VITE_E2E_STANDIN === '1' && typeof import.meta.env.VITE_E2E_REMOVAL_THRESHOLDS === 'string') {
    try { return parseRemovalThresholds({ removal: JSON.parse(import.meta.env.VITE_E2E_REMOVAL_THRESHOLDS) }); } catch { /* unreadable: the shipped ones */ }
  }
  return removalThresholds;
}

/** A phone photo may be stored sideways with an EXIF tag that says how to turn it. The tag is dropped (it is metadata), so a turned photo is redrawn upright first; an upright one is copied byte for byte. */
async function upright(bytes: Uint8Array): Promise<Uint8Array | null> {
  try {
    const bitmap = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), { imageOrientation: 'from-image' });
    const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d'); if (!ctx) return null;
    ctx.drawImage(bitmap, 0, 0); bitmap.close();
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.95));
    return blob ? new Uint8Array(await blob.arrayBuffer()) : null;
  } catch { return null; }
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


/** The suggesters say only the code `suggest.failed`, with no data, when they fail or hit a limit (security MUST 2.3); this writes that one registered line. Registered once. */
let registered = false;
export function registerSuggestLogging(): void {
  if (registered) return;
  registered = true;
  onSuggestFailure(() => { log('suggest.failed'); });
}

/** `takeTexts()` hands over, once, the text of the kept pages for the on-device suggestions of UP-7 (S5-A8) and forgets it; the text is never stored, logged or sent from here. */
export function browserPorts(o: { api: FamilyApi; token: () => Promise<string | null> }): UploadPorts & { takeTexts(): string[]; /** The copy that will be stored, once, to be seen beside the check (STORY-133). */ takePaper(): Uint8Array | null; forget(): void } {
  registerSuggestLogging();
  let held: string[] = [];
  let paper: Uint8Array | null = null;
  let seen: { bytes: Uint8Array; layouts: Awaited<ReturnType<typeof analyseFile>> } | null = null; // the layouts of the last optimise step, reused when no page was removed
  let kept: { bytes: Uint8Array; layouts: Awaited<ReturnType<typeof analyseFile>> } | null = null; // the stored copy's layouts, from pageTexts to layouts
  const withToken = async <T,>(fn: (token: string) => Promise<T>): Promise<T> => {
    const token = await o.token();
    if (!token) throw new Error('no session');
    return fn(token);
  };
  return {
    takePaper: () => { const x = paper; paper = null; return x; },
    takeTexts: () => { const x = held; held = []; return x; },
    forget: () => { held = []; paper = null; seen = null; kept = null; }, // a stopped or cancelled job keeps no page text in memory
    limits: { maxUploadBytes: uploadCap() },
    engines: {
      async strip(bytes) {
        const r = await processFile(bytes);
        return r.ok ? { ok: true, bytes: r.bytes, pageCount: r.pageCount } : { ok: false, reason: r.reason };
      },
      async optimise(cleaned, picked) {
        // STORY-007: only a page proven blank, in the file as picked, is removed; with none the cleaned copy is the one stored
        const layouts = await analyseFile(cleaned);
        seen = { bytes: cleaned, layouts };
        // "nothing_to_remove" only when every check answered; a check that could not be made is a failure ("Not optimised", OD-013)
        const failed = { ok: false as const, reason: 'unreadable' }; const nothing = { ok: false as const, reason: 'nothing_to_remove' };
        if (!layouts) return failed;
        const cfg = { ...thresholds(), blankOnly: true }; // the E2E override cannot turn the other kinds back on
        const blank = picked ? await readBlank(picked) : null;
        if (blank === null || blank.length !== layouts.length) return failed;
        if (!blank.includes(true)) return nothing;
        const hasText = layouts.some((p) => p.items.length > 0);
        // second locks, each from another reader: the engine sees no text, no drawn shape and no picture on the page either
        const seenImages = await readImages(cleaned, cleaned);
        if (seenImages === null || seenImages.pages.length !== layouts.length) return failed;
        const pictures = (i: number): boolean | null => paintsPicture(seenImages.pages[i]);
        const evidence = layouts.map((p, i) => evidenceOf({ text: { page: p.page, width: p.width, height: p.height, items: p.items }, graphicsAreaFraction: p.graphicsAreaFraction, inkCoverage: null, textState: hasText ? 'ok' : 'too_little', pictures: pictures(i), provablyBlank: blank[i] === true }));
        const plan = planRemoval(classifyPages(evidence, cfg), cfg);
        if (plan.remove.length === 0) return plan.note === 'no_thresholds' ? failed : nothing;
        const r = await optimiseFile(cleaned, plan);
        return r.ok ? { ok: true, bytes: r.bytes, pageCount: r.pageCount, removedPages: r.removedPageCount, label: r.label } : { ok: false, reason: r.reason };
      },
      shrink: (cleaned) => shrinkFile(cleaned), // STORY-126
      async cleanImage(bytes, mime) {
        const lossless = cleanImageBytes(bytes, mime);
        if (!lossless.ok) return { ok: false, reason: 'unreadable' };
        if (mime === 'image/jpeg' && jpegOrientation(bytes) > 1) {
          const turned = await upright(bytes);
          const again = turned ? cleanImageBytes(turned, mime) : null;
          if (again?.ok) { paper = again.bytes; return { ok: true, bytes: again.bytes }; }
        }
        paper = lossless.bytes;
        return { ok: true, bytes: lossless.bytes };
      },
      async pageTexts(finalBytes) {
        const texts = await readTexts(finalBytes);
        const layouts = seen !== null && seen.bytes === finalBytes ? seen.layouts : await analyseFile(finalBytes).catch(() => null);
        seen = null;
        kept = { bytes: finalBytes, layouts };
        paper = finalBytes;
        held = layouts ? await pageTextsOfYielding(layouts.map((l) => ({ page: l.page, width: l.width, height: l.height, items: l.items }))) : []; // yields between pages
        return texts;
      },
      // S5-A12: what the value reader needs. A page whose images cannot be told reports none, so it is not read as born-digital
      async layouts(finalBytes, pickedBytes) {
        const pages = kept !== null && kept.bytes === finalBytes ? kept.layouts : await analyseFile(finalBytes);
        kept = null;
        if (!pages) return null;
        const images = await readImages(finalBytes, pickedBytes);
        return {
          pages: pages.map((p, i) => ({ page: p.page, width: p.width, height: p.height, items: p.items, ...(images && images.pages.length === pages.length ? images.pages[i] : null) })),
          metadata: images?.metadata,
        };
      },
    },
    hash: (bytes) => sha256Hex(bytes),
    api: {
      createUpload: (body) => withToken((t) => o.api.createUpload(t, body)),
      // S5-A9: the hashes go in the POST body to our own backend and nowhere else; a failure is "could not check", never "no match"
      findDuplicateDocuments: (hashes) => withToken((t) => o.api.findDuplicateDocuments(t, hashes)).catch(() => ({ ok: false as const })),
      findSameContentReports: (profileId) => withToken((t) => o.api.findSameContentReports(t, profileId)).catch(() => ({ ok: false as const })),
      savePages: (id, pages) => withToken((t) => o.api.savePages(t, id, pages)),
      saveValues: (rows) => withToken((t) => o.api.saveValues(t, rows)),
      async put(url, headers, bytes) {
        const res = await fetch(url, { method: 'PUT', headers, body: bytes as Uint8Array<ArrayBuffer>, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
        return res.ok;
      },
      complete: (id) => withToken((t) => o.api.completeUpload(t, id)),
      abandonUpload: (id) => withToken((t) => o.api.abandonUpload(t, id)).catch(() => false),
    },
    log: (_event, fields) => { logFailure(fields?.errorCode ?? 'save_failed'); },
  };
}
