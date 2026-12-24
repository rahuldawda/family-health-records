// S5-A11 (STORY-014 AC4, security plan R1 and 2.2 option A): the picture of one row on Android. The stored report is fetched once per report per visit (one `sign-download`, one `view` entry) and
// copied to the engines' private temporary folder (the one place PDFium can read it, security S5-B10 R3.2); the page is drawn to a PNG there by the isolated PDFium service. There is NO crop file: the
// screen shows that page picture clipped to the crop rectangle (extraction/crop.ts) inside a view. The copy and the pictures are removed when the review is left, at lock and at sign-out
// (and the start sweep removes what a kill leaves). Nothing is cached by the network client: the GET asks for no-store as a header and never as an option.
import { REVIEW_CONFIG, boxFromStored, cropView, type CropView, type ReviewApi } from '@fhr/core';
import { encodeBase64Async } from '../../modules/fhr-pdf/base64.ts';

export type PictureFailure = 'not_found' | 'rate_limited' | 'offline' | 'failed';
export class PictureError extends Error {
  readonly kind: PictureFailure;
  constructor(kind: PictureFailure) { super(kind); this.kind = kind; }
}

/** The page picture (a file in the app's private folder), its size, the crop and the row on the page, all as fractions. */
export interface PagePicture { uri: string; privateDir: string; width: number; height: number; view: CropView; row: { x: number; y: number; w: number; h: number } }

// typed locally: a type import of native.ts would pull the Expo global types into the Node-side typecheck; required only when called, so tests and the web never load it
interface Native {
  createTemp(base64: string): Promise<string>;
  render(path: string, pageIndex: number, width: number): Promise<{ width: number; height: number; path: string }>;
  removeTemp(path: string): Promise<void>;
  /** Absent only in the older test doubles; the native module has it. */
  stop?(): Promise<void>;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadNative = (): Native => (require('../../modules/fhr-pdf/native.ts') as { native: () => Native }).native();

/** The app's real cache folder (where the engines write), from the file system module, without a trailing slash. */
function realCacheDir(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const uri = (require('expo-file-system') as { Paths: { cache: { uri: string } } }).Paths.cache.uri;
  return uri.replace(/^file:\/\//, '').replace(/\/+$/, '');
}

const FILE_MS = 20_000;
/** The upload engines' limit (modules/fhr-pdf/index.ts). The native side alone would wait 10 minutes, and its one worker thread makes every later page wait too. */
export const RENDER_MS = 30_000;

export function createPictures(api: ReviewApi, getToken: () => Promise<string | null>, load: () => Native = loadNative, cacheDir: () => string = realCacheDir) {
  const files = new Map<string, Promise<string>>();
  const pages = new Map<string, Promise<{ path: string; width: number; height: number }>>();
  const owned = new Map<string, string[]>(); // report id -> its files
  let disposed = false;
  const downloads = new Set<AbortController>();
  const running = new Map<string, () => void>(); // page key -> give up the render in hand
  const own = (doc: string, path: string): void => { owned.set(doc, [...(owned.get(doc) ?? []), path]); };
  async function remove(paths: string[]): Promise<void> {
    let native: Native | null = null;
    try { native = load(); } catch { /* no module: nothing to remove */ }
    for (const path of paths) { try { await native?.removeTemp(path); } catch { /* the start sweep removes what is left */ } }
  }
  /** The person moved to another report: the files of every other report go now. */
  async function dropOthers(keep: string): Promise<void> {
    for (const doc of [...owned.keys()]) {
      if (doc === keep) continue;
      const paths = owned.get(doc) ?? [];
      owned.delete(doc); files.delete(doc);
      for (const k of [...pages.keys()]) if (k.startsWith(`${doc}:`)) pages.delete(k);
      await remove(paths);
    }
  }

  /** The stored report's bytes. Given up after `FILE_MS` or at `dispose()`, and then aborted: late bytes are never used. */
  async function download(url: string): Promise<Uint8Array> {
    const ctl = new AbortController();
    downloads.add(ctl);
    const t = setTimeout(() => ctl.abort(), FILE_MS);
    const given = new Promise<never>((_resolve, reject) => { ctl.signal.addEventListener('abort', () => reject(new PictureError('offline'))); });
    const got = (async () => {
      let res: Response;
      try { res = await fetch(url, { method: 'GET', credentials: 'omit', headers: { 'cache-control': 'no-store' }, signal: ctl.signal }); } catch { throw new PictureError('offline'); }
      if (!res.ok) throw new PictureError(res.status === 404 ? 'not_found' : 'failed');
      return new Uint8Array(await res.arrayBuffer());
    })();
    try { return await Promise.race([got, given]); } finally { clearTimeout(t); downloads.delete(ctl); }
  }

  function file(documentId: string): Promise<string> {
    let p = files.get(documentId);
    if (p) return p;
    p = (async () => {
      const token = await getToken();
      if (disposed || !token) throw new PictureError('failed');
      const link = await api.sign(token, documentId); // one per report per visit
      if (disposed) throw new PictureError('failed');
      if (!link.ok) throw new PictureError(link.code);
      const bytes = await download(link.url);
      const base64 = await encodeBase64Async(bytes);
      if (disposed) throw new PictureError('failed'); // left meanwhile: no copy is written
      const path = await load().createTemp(base64);
      if (disposed) { await remove([path]); throw new PictureError('failed'); } // finished after the cleanup: gone at once
      own(documentId, path);
      return path;
    })();
    files.set(documentId, p);
    p.catch(() => { if (files.get(documentId) === p) files.delete(documentId); });
    return p;
  }
  /** One page drawn by the isolated service. Given up after `RENDER_MS`, when the page is left, or at `dispose()`: the service is then stopped, and a late picture is removed. */
  function render(key: string, path: string, pageIndex: number): Promise<{ width: number; height: number; path: string }> {
    const native = load();
    return new Promise((resolve, reject) => {
      let over = false;
      const end = (): void => { over = true; clearTimeout(timer); running.delete(key); };
      const giveUp = (): void => {
        end();
        pages.delete(key);
        void native.stop?.().catch(() => undefined);
        reject(new PictureError('failed'));
      };
      const timer = setTimeout(giveUp, RENDER_MS);
      running.set(key, giveUp);
      native.render(path, pageIndex, REVIEW_CONFIG.pageRenderWidth).then(
        (r) => { if (over) { void remove([r.path]); return; } end(); resolve(r); },
        (e: unknown) => { if (over) return; end(); reject(e); },
      );
    });
  }
  function page(documentId: string, pageNo: number) {
    if (disposed) return Promise.reject(new PictureError('failed'));
    const key = `${documentId}:${pageNo}`;
    let p = pages.get(key);
    if (p) return p;
    p = (async () => {
      const path = await file(documentId);
      if (disposed) throw new PictureError('failed');
      try {
        const r = await render(key, path, Math.max(0, pageNo - 1));
        if (disposed) { await remove([r.path]); throw new PictureError('failed'); }
        own(documentId, r.path);
        return { path: r.path, width: r.width, height: r.height };
      } catch { throw new PictureError('failed'); }
    })();
    pages.set(key, p);
    p.catch(() => { if (pages.get(key) === p) pages.delete(key); });
    return p;
  }
  /** A page picture must sit directly in the app's own cache folder, which comes from the file system, never from the picture's own path. */
  function shown(path: string): { uri: string; privateDir: string } {
    const dir = cacheDir();
    if (!dir.startsWith('/') || !path.startsWith(`${dir}/`) || path.slice(dir.length + 1).includes('/')) throw new PictureError('failed');
    return { uri: `file://${path}`, privateDir: dir };
  }
  return {
    /** One whole page of the report (DF-4, S5-B10). The same copy and pages as the crops, so one visit is one `sign-download`. */
    async wholePage(documentId: string, pageNo: number): Promise<{ uri: string; privateDir: string }> {
      await dropOthers(documentId);
      const pg = await page(documentId, pageNo);
      if (disposed) throw new PictureError('failed');
      return shown(pg.path);
    },
    /** The page picture with the crop rectangle and the row inside it. A value with no usable box has no crop. */
    async crop(documentId: string, pageNo: number, bbox: readonly number[] | null): Promise<PagePicture> {
      const view = cropView(bbox);
      const row = boxFromStored(bbox);
      if (!view || !row) throw new PictureError('failed');
      await dropOthers(documentId);
      const pg = await page(documentId, pageNo);
      if (disposed) throw new PictureError('failed');
      return { ...shown(pg.path), width: pg.width, height: pg.height, view, row: { x: row[0], y: row[1], w: row[2] - row[0], h: row[3] - row[1] } };
    },
    /** The page is no longer looked at: a render still running for it is stopped. A finished picture stays for the visit. */
    leave(documentId: string, pageNo: number): void { running.get(`${documentId}:${pageNo}`)?.(); },
    /** Removes the copy and every page picture of this visit. */
    async dispose(): Promise<void> {
      disposed = true;
      for (const ctl of downloads) ctl.abort();
      downloads.clear();
      for (const giveUp of [...running.values()]) giveUp();
      const mine = [...owned.values()].flat();
      owned.clear(); pages.clear(); files.clear();
      await remove(mine);
    },
  };
}
export type Pictures = ReturnType<typeof createPictures>;
