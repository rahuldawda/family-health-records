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
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const loadNative = (): Native => (require('../../modules/fhr-pdf/native.ts') as { native: () => Native }).native();

export function createPictures(api: ReviewApi, getToken: () => Promise<string | null>, load: () => Native = loadNative) {
  const files = new Map<string, Promise<string>>();
  const pages = new Map<string, Promise<{ path: string; width: number; height: number }>>();
  const owned: string[] = [];
  let disposed = false;

  function file(documentId: string): Promise<string> {
    let p = files.get(documentId);
    if (p) return p;
    p = (async () => {
      const token = await getToken();
      if (!token) throw new PictureError('failed');
      const link = await api.sign(token, documentId); // one per report per visit
      if (!link.ok) throw new PictureError(link.code);
      let res: Response;
      try { res = await fetch(link.url, { method: 'GET', credentials: 'omit', headers: { 'cache-control': 'no-store' } }); } catch { throw new PictureError('offline'); }
      if (!res.ok) throw new PictureError(res.status === 404 ? 'not_found' : 'failed');
      const bytes = new Uint8Array(await res.arrayBuffer());
      const path = await load().createTemp(await encodeBase64Async(bytes));
      owned.push(path);
      return path;
    })();
    files.set(documentId, p);
    p.catch(() => { if (files.get(documentId) === p) files.delete(documentId); });
    return p;
  }
  function page(documentId: string, pageNo: number) {
    const key = `${documentId}:${pageNo}`;
    let p = pages.get(key);
    if (p) return p;
    p = (async () => {
      const path = await file(documentId);
      try {
        const r = await load().render(path, Math.max(0, pageNo - 1), REVIEW_CONFIG.pageRenderWidth);
        owned.push(r.path);
        return { path: r.path, width: r.width, height: r.height };
      } catch { throw new PictureError('failed'); }
    })();
    pages.set(key, p);
    p.catch(() => { if (pages.get(key) === p) pages.delete(key); });
    return p;
  }
  return {
    /** The page picture with the crop rectangle and the row inside it. A value with no usable box has no crop. */
    async crop(documentId: string, pageNo: number, bbox: readonly number[] | null): Promise<PagePicture> {
      const view = cropView(bbox);
      const row = boxFromStored(bbox);
      if (!view || !row) throw new PictureError('failed');
      const pg = await page(documentId, pageNo);
      if (disposed) throw new PictureError('failed');
      const slash = pg.path.lastIndexOf('/');
      return { uri: `file://${pg.path}`, privateDir: pg.path.slice(0, slash), width: pg.width, height: pg.height, view, row: { x: row[0], y: row[1], w: row[2] - row[0], h: row[3] - row[1] } };
    },
    /** Removes the copy and every page picture of this visit. */
    async dispose(): Promise<void> {
      disposed = true;
      const mine = owned.splice(0);
      pages.clear(); files.clear();
      let native: Native | null = null;
      try { native = load(); } catch { /* no module: nothing to remove */ }
      for (const path of mine) { try { await native?.removeTemp(path); } catch { /* the start sweep removes what is left */ } }
    },
  };
}
export type Pictures = ReturnType<typeof createPictures>;
