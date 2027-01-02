// STORY-126 (OD-058, ADR-015): a cleaned PDF (the output of strip.ts) in, the same PDF with less in it out. Three things happen, the first two without any loss:
//   1. objects that are the same byte for byte (a letterhead or a font stored once a page) become one;
//   2. data that is stored unpacked, or as text (ASCII85, hex), is packed;
//   3. a picture with clearly more detail than the floor is written again as a JPEG at the floor (SETTINGS below); any other keeps its bytes.
// Not one byte of a page's content, of a font or of a colour space is changed, so the text, its place and every drawn line stay as they were. A picture is only touched when everything about it is understood: see `pictureOf`.
// The result is checked like the output of the strip and by the engine (same pages, same text); whatever goes wrong, the caller keeps the file it had (OD-013). Bytes in, bytes out, no I/O, never throws.
import { PDFArray, PDFBool, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, type PDFObject } from '@cantoo/pdf-lib';
import { deflate, packingOf, setPacking, unpack } from './filters.ts';
import { pageImages, type PageDrawings } from './graphics.ts';
import { DEFAULT_LIMITS, type Limits } from './limits.ts';
import { makePace, type Pace, type StripPace } from './pace.ts';
import { flateRows, type PictureCodec, type PictureJob } from './picture-rows.ts';
import { activeLeft, type Inspect } from './strip.ts';

/** The numbers of ADR-015, measured there. `page`: a picture that covers at least `pageShare` of a page (a scan, a photo, a letterhead). `detail`: a smaller one (a logo, a signature, a bar code). */
export const SETTINGS = {
  page: { ppi: 250, quality: 80 }, detail: { ppi: 300, quality: 90 }, pageShare: 0.25,
  /** A large picture with the shape of a camera's (4:3, 3:2, 16:9) is taken for a photo of a page: the paper in it is smaller than the picture, so the floor is this many times higher. */
  photo: 1.25, camera: [4 / 3, 3 / 2, 16 / 9], cameraSlack: 0.01,
  /** A picture is written again only when it has at least this many times the floor. With less it keeps its bytes. */
  margin: 1.15,
  /** The new picture is used only when it saves this share of the old one and half of `minBytes`. A stream smaller than `minBytes` is not tried. */
  minSaving: 0.25, minBytes: 8 * 1024,
  /** More pixels than this are not opened (600 ppi of A4 is 35 million). */
  maxPixels: 40_000_000,
  /** A picture with a longer side is not opened either: no page needs it, and a few rows of it take a great deal of memory. */
  maxSide: 16_384,
  /** A JPEG in more parts than this is not opened: an ordinary progressive one has about 10, and each part is a walk over the whole picture. */
  maxScans: 20,
  /** No new picture is started after this many milliseconds; the file is then finished with what is done. */
  picturesMs: 12_000,
} as const;

export interface ShrinkOptions { inspect: Inspect; codec?: PictureCodec; limits?: Partial<Limits>; signal?: AbortSignal; pace?: StripPace; picturesMs?: number }
/** `pictures`: how many were written again. `nothing_to_shrink`: the file is as small as it gets here, which is no fault. */
export type ShrinkReason = 'nothing_to_shrink' | 'timeout' | 'verification_failed' | 'unreadable';
/** `notOptimised`: pictures were tried and every one of them failed (OD-013: the person is told). What could be done without the pictures is done all the same. */
export type ShrinkResult = { ok: true; bytes: Uint8Array; pageCount: number; pictures: number; notOptimised?: true } | { ok: false; reason: ShrinkReason; notOptimised?: true };

class Stop extends Error { reason: ShrinkReason; constructor(reason: ShrinkReason) { super(reason); this.reason = reason; } }
const N = (k: string): PDFName => PDFName.of(k);
const nameOf = (o: PDFObject | undefined): string => (o instanceof PDFName ? o.decodeText() : '');
const numberOf = (o: PDFObject | undefined): number => (o instanceof PDFNumber ? o.asNumber() : NaN);

// ---------- 1. one of each
const SINGLE = new Set(['Page', 'Pages', 'Catalog']); // a page is itself, also when another page looks the same
const sameBytes = async (a: Uint8Array, b: Uint8Array, pace: Pace): Promise<boolean> => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) return false; if ((i & 0x3ffff) === 0x3ffff) await pace(); } return true; };
/** Points every reference to an object at the first object that is the same, and drops the others. In rounds, because two fonts are the same only after their font files are one. Says which object each dropped one became. */
async function mergeSame(doc: PDFDocument, pace: Pace): Promise<Map<string, string>> {
  const ctx = doc.context; const became = new Map<string, string>();
  for (let round = 0; round < 6; round++) {
    const first = new Map<string, { ref: PDFRef; o: PDFObject }[]>(); const now = new Map<string, PDFRef>();
    for (const [ref, o] of ctx.enumerateIndirectObjects()) {
      await pace();
      const dict = o instanceof PDFStream ? o.dict : o instanceof PDFDict ? o : null;
      if (!dict && !(o instanceof PDFArray)) continue;
      if (dict && SINGLE.has(nameOf(dict.get(N('Type'))))) continue;
      if (o instanceof PDFStream && !(o instanceof PDFRawStream)) continue;
      const key = (o instanceof PDFRawStream ? `${o.getContentsSize()} ` : '') + (dict ?? o).toString();
      const others = first.get(key) ?? []; if (others.length === 0) first.set(key, others);
      let twin: PDFRef | null = null;
      for (const other of others) if (!(o instanceof PDFRawStream) || (other.o instanceof PDFRawStream && await sameBytes(other.o.getContents(), o.getContents(), pace))) { twin = other.ref; break; }
      if (twin) now.set(ref.tag, twin); else if (others.length < 4) others.push({ ref, o });
    }
    if (now.size === 0) break;
    const point = (o: PDFObject): void => {
      if (o instanceof PDFStream) point(o.dict);
      else if (o instanceof PDFDict) { for (const [k, v] of o.entries()) { const t = v instanceof PDFRef ? now.get(v.tag) : undefined; if (t) o.set(k, t); else if (v instanceof PDFDict || v instanceof PDFArray) point(v); } }
      else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) { const v = o.get(i); const t = v instanceof PDFRef ? now.get(v.tag) : undefined; if (t) o.set(i, t); else if (v instanceof PDFDict || v instanceof PDFArray) point(v); }
    };
    for (const [ref, o] of ctx.enumerateIndirectObjects()) { if (now.has(ref.tag)) ctx.delete(ref); else point(o); await pace(); }
    for (const [a, b] of became) { const c = now.get(b); if (c) became.set(a, c.tag); }
    for (const [a, b] of now) became.set(a, b.tag);
  }
  return became;
}

// ---------- 2. packed
const TEXTUAL = new Set(['ASCII85Decode', 'ASCIIHexDecode']);
/** Packs a stream that is stored as it is, and takes off a packing that only makes the data longer. True: one was taken off. */
async function packStream(s: PDFRawStream, left: { bytes: number }, pace: Pace): Promise<boolean> {
  const p = packingOf(s.dict); if (!p) return false;
  const all = [...p.packed, ...(p.picture ? [p.picture === 'jpeg' ? 'DCTDecode' : 'JPXDecode'] : [])]; const before = s.getContents();
  let k = 0; while (k < p.packed.length && TEXTUAL.has(p.packed[k]!)) k++;
  let bytes = before; let filters = all; let parms = p.parms;
  if (k > 0) {
    const open = await unpack(all.slice(0, k), p.parms.slice(0, k), before, (n) => { left.bytes -= n; if (left.bytes < 0) throw new Stop('nothing_to_shrink'); }, pace);
    if (!open || open.damaged) return false;
    bytes = open.bytes; filters = all.slice(k); parms = p.parms.slice(k);
  }
  if (filters.length > 1) return false;
  if (filters.length === 0) { const packed = await deflate(bytes, pace); if (packed.length < bytes.length) { bytes = packed; filters = ['FlateDecode']; parms = []; } }
  if (bytes.length >= before.length || filters.length === 0) return false;
  s.updateContents(bytes); setPacking(s.dict, filters[0]!, parms[0]);
  return k > 0;
}

// ---------- 3. the pictures
/** What a JPEG says of itself, and its bytes without anything that is not needed to draw it. Null: not a whole baseline, extended or progressive JPEG with 8 bits, one grey or three colour channels. */
function readHead(b: Uint8Array): { width: number; height: number; channels: 1 | 3; bytes: Uint8Array } | null {
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [b.subarray(0, 2)]; let frame: { width: number; height: number; channels: 1 | 3 } | null = null;
  for (let i = 2; i + 4 <= b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!; const len = (b[i + 2]! << 8) | b[i + 3]!; const next = i + 2 + len;
    if (m < 0xc0 || (m >= 0xd0 && m <= 0xd9) || len < 2 || next > b.length) return null;
    if (m === 0xda) {
      let end = b.length; while (end > next && b[end - 1] !== 0xd9 && b.length - end < 8) end--; // a line end after the picture
      if (b[end - 2] !== 0xff || b[end - 1] !== 0xd9 || !frame) return null;
      // within the packed samples 0xff is always followed by 0 or a restart mark, so these two bytes are the start of a part and nothing else
      let scans = 0; for (let k = b.indexOf(0xff, i); k >= 0 && k < end - 1; k = b.indexOf(0xff, k + 1)) if (b[k + 1] === 0xda && ++scans > SETTINGS.maxScans) return null;
      parts.push(b.subarray(i, end));
      const bytes = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { bytes.set(p, at); at += p.length; }
      return { ...frame, bytes };
    }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4) {
      const channels = b[i + 9]!; if (m > 0xc2 || frame || b[i + 4] !== 8 || (channels !== 1 && channels !== 3)) return null;
      frame = { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]!, channels };
    }
    // a colour profile in the JPEG is not used by PDF viewers, so the decoder of the platform must not see it either; the Adobe segment says how the colours are written
    if (m === 0xe0 || m === 0xee || !((m >= 0xe0 && m <= 0xef) || m === 0xfe)) parts.push(b.subarray(i, next));
    i = next;
  }
  return null;
}
/** Grey or red, green and blue, by a colour space whose samples can be averaged as they are; anything else (CMYK, a palette, separations, Lab) is left alone. */
function channelsOf(space: PDFObject | undefined): { channels: 1 | 3; device: boolean } | null {
  const name = nameOf(space instanceof PDFArray ? space.lookup(0) : space);
  if (name === 'DeviceGray' || name === 'DeviceRGB') return { channels: name === 'DeviceGray' ? 1 : 3, device: true };
  if (name === 'CalGray' || name === 'CalRGB') return { channels: name === 'CalGray' ? 1 : 3, device: false };
  const profile = name === 'ICCBased' && space instanceof PDFArray ? space.lookup(1) : undefined; const n = profile instanceof PDFStream ? numberOf(profile.dict.lookup(N('N'))) : NaN;
  return n === 1 || n === 3 ? { channels: n, device: false } : null;
}
/** Keys that change what the samples mean. A picture with one of them keeps its bytes. */
const UNSAFE = ['ImageMask', 'IM', 'Mask', 'Matte', 'SMaskInData', 'Alternates', 'D', 'F', 'DP', 'W', 'H', 'CS', 'BPC'];
const plainDecode = (o: PDFObject | undefined): boolean => o === undefined || (o instanceof PDFArray && o.asArray().every((_, i) => numberOf(o.lookup(i)) === (i & 1)));
type Picture = Omit<PictureJob, 'toWidth' | 'toHeight' | 'quality'> & { device: boolean };
/** The picture in this stream when everything about it is understood, or null: then it stays as it is. */
function pictureOf(s: PDFRawStream): Picture | null {
  const d = s.dict; const at = (k: string): PDFObject | undefined => d.lookup(N(k));
  if (nameOf(at('Subtype')) !== 'Image' || UNSAFE.some((k) => { const v = at(k); return v !== undefined && !(v instanceof PDFBool && !v.asBoolean()); }) || at('SMask') !== undefined || !plainDecode(at('Decode')) || numberOf(at('BitsPerComponent')) !== 8) return null;
  const width = numberOf(at('Width')); const height = numberOf(at('Height')); const space = channelsOf(at('ColorSpace')); const p = packingOf(d);
  if (!space || !p || !Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > SETTINGS.maxSide || height > SETTINGS.maxSide || width * height > SETTINGS.maxPixels) return null;
  const parms = p.parms[0]; const base = { width, height, ...space };
  if (p.picture === 'jpeg' && p.packed.length === 0) {
    if (parms instanceof PDFDict && parms.has(N('ColorTransform'))) return null;
    const head = readHead(s.getContents());
    return head && head.width === width && head.height === height && head.channels === space.channels ? { ...base, kind: 'jpeg', bytes: head.bytes, predictor: 1 } : null;
  }
  if (p.picture !== null || p.packed.join() !== 'FlateDecode') return null;
  const ask = (k: string, or: number): number => (parms instanceof PDFDict && parms.has(N(k)) ? numberOf(parms.lookup(N(k))) : or); const predictor = ask('Predictor', 1);
  if (!(predictor === 1 || predictor === 2 || (predictor >= 10 && predictor <= 15)) || (predictor > 1 && (ask('Columns', 1) !== width || ask('Colors', 1) !== space.channels || ask('BitsPerComponent', 8) !== 8))) return null;
  return { ...base, kind: 'flate', bytes: s.getContents(), predictor };
}
/** A soft mask that lets everything through says nothing: it is taken off, so the picture can be looked at. Many programs add one to every PNG. */
async function dropOpaqueMask(s: PDFRawStream, left: { bytes: number }, pace: Pace): Promise<void> {
  const mask = s.dict.lookup(N('SMask')); if (!(mask instanceof PDFRawStream) || mask.dict.has(N('Matte')) || !plainDecode(mask.dict.lookup(N('Decode')))) return;
  const width = numberOf(mask.dict.lookup(N('Width'))); const height = numberOf(mask.dict.lookup(N('Height'))); const p = packingOf(mask.dict);
  if (numberOf(mask.dict.lookup(N('BitsPerComponent'))) !== 8 || !p || p.picture || p.packed.join() !== 'FlateDecode' || !(width <= SETTINGS.maxSide && height <= SETTINGS.maxSide && width * height <= left.bytes)) return;
  const parms = p.parms[0]; const predictor = parms instanceof PDFDict && parms.has(N('Predictor')) ? numberOf(parms.lookup(N('Predictor'))) : 1;
  if (predictor !== 1 && !(predictor >= 10 && predictor <= 15 && parms instanceof PDFDict && numberOf(parms.lookup(N('Columns'))) === width)) return;
  let opaque = true; left.bytes -= width * height;
  const whole = await flateRows({ kind: 'flate', bytes: mask.getContents(), predictor, width, height, channels: 1, toWidth: width, toHeight: height, quality: 0 }, (samples, rows) => { for (let i = 0; opaque && i < rows * width; i++) if (samples[i] !== 255) opaque = false; }, pace);
  if (whole && opaque) s.dict.delete(N('SMask'));
}

/** Calls `found` with the tag of every object that can be reached from here and is not in `seen` yet, and puts it there. Control is handed back on the way: a file can have 100,000 objects. */
async function reach(from: PDFObject | undefined, doc: PDFDocument, seen: Set<string>, pace: Pace, found?: (tag: string) => void): Promise<void> {
  const stack = [from]; let n = 0;
  while (stack.length > 0) {
    if ((++n & 255) === 0) await pace();
    let o = stack.pop();
    if (o instanceof PDFRef) { if (seen.has(o.tag)) continue; seen.add(o.tag); found?.(o.tag); o = doc.context.lookup(o); }
    if (o instanceof PDFStream) o = o.dict;
    if (o instanceof PDFDict) for (const [, v] of o.entries()) stack.push(v); else if (o instanceof PDFArray) for (let i = 0; i < o.size(); i++) stack.push(o.get(i));
  }
}
type Places = Map<string, { w: number; h: number; large: boolean }>;
/** For each picture, by tag: the largest size it is drawn at, in points, and whether it covers a good part of a page. On a page that was not understood every picture it can reach counts as drawn over the whole page. */
async function placesOf(doc: PDFDocument, drawings: PageDrawings[], pace: Pace): Promise<Places> {
  const places: Places = new Map(); const unknown: { side: number; from: PDFObject | undefined }[] = [];
  const add = (tag: string, w: number, h: number, large: boolean): void => { const had = places.get(tag); places.set(tag, { w: Math.max(had?.w ?? 0, w), h: Math.max(had?.h ?? 0, h), large: large || had?.large === true }); };
  for (const [i, page] of doc.getPages().entries()) {
    await pace();
    const d = drawings[i]; const { width, height } = page.getSize(); const unit = d?.unit ?? 1;
    for (const [tag, { w, h }] of d?.drawn ?? []) add(tag, w * unit, h * unit, w * h * unit * unit >= SETTINGS.pageShare * (d!.size || width * height));
    if (!d?.known) unknown.push({ side: Math.max(width, height) * Math.max(1, unit), from: page.node.Resources() });
  }
  // the largest page first, so an object that several pages reach has its largest size the first time and is never walked again
  const seen = new Set<string>(); const walked = new Set<PDFObject | undefined>();
  for (const { side, from } of unknown.sort((a, b) => b.side - a.side)) if (!walked.has(from) && walked.add(from)) await reach(from, doc, seen, pace, (tag) => add(tag, side, side, false));
  return places;
}

/** Is this large picture a photo of a page, by its shape? */
const fromCamera = (width: number, height: number): boolean => { const shape = Math.max(width, height) / Math.min(width, height); return SETTINGS.camera.some((c) => Math.abs(shape / c - 1) <= SETTINGS.cameraSlack); };
/** Writes the pictures again that have clearly more detail than the floor; says how many, and how many were tried and could not be done. */
async function shrinkPictures(doc: PDFDocument, places: Places, codec: PictureCodec, pace: Pace, until: number): Promise<{ done: number; failed: number }> {
  const ctx = doc.context; const left = { bytes: DEFAULT_LIMITS.maxInflatedBytes }; let done = 0; let failed = 0; const order: [PDFRef, PDFRawStream][] = [];
  for (const [ref, o] of ctx.enumerateIndirectObjects()) { await pace(); if (o instanceof PDFRawStream && places.has(ref.tag) && o.getContentsSize() >= SETTINGS.minBytes && nameOf(o.dict.lookup(N('Subtype'))) === 'Image') order.push([ref, o]); }
  order.sort((a, b) => b[1].getContentsSize() - a[1].getContentsSize()); // the largest first: when the time is over, most is done
  for (const [, s] of order) { await pace(); await dropOpaqueMask(s, left, pace); }
  const masks = new Set<PDFObject | undefined>();
  for (const [, o] of ctx.enumerateIndirectObjects()) { await pace(); if (o instanceof PDFStream) { masks.add(o.dict.lookup(N('SMask'))); masks.add(o.dict.lookup(N('Mask'))); } }
  for (const [ref, s] of order) {
    if (Date.now() >= until) break;
    await pace();
    const place = places.get(ref.tag)!; if (masks.has(s) || !(place.w > 0 && place.h > 0)) continue;
    const picture = pictureOf(s); if (!picture || (picture.channels === 1 && !codec.keepsGrey && !picture.device)) continue;
    const { ppi, quality } = place.large ? SETTINGS.page : SETTINGS.detail; const { width, height } = picture; const floor = place.large && fromCamera(width, height) ? ppi * SETTINGS.photo : ppi;
    // a picture at the floor or below it, or a little over it, is never written again: that would only cost it something (STORY-126 AC4)
    const across = (floor * place.w) / 72; const down = (floor * place.h) / 72; if (Math.max(across / width, down / height) * SETTINGS.margin > 1) continue;
    const job: PictureJob = { kind: picture.kind, bytes: picture.bytes, predictor: picture.predictor, width, height, channels: picture.channels, toWidth: Math.max(1, Math.ceil(across)), toHeight: Math.max(1, Math.ceil(down)), quality };
    const r = await codec.encode(job, pace).catch((e: unknown) => { if (e instanceof Stop) throw e; return null; });
    const size = s.getContentsSize(); if (!r) { failed++; continue; }
    if (size - r.bytes.length < Math.max(SETTINGS.minBytes / 2, size * SETTINGS.minSaving)) continue;
    const head = readHead(r.bytes); if (!head || head.width !== job.toWidth || head.height !== job.toHeight || head.channels !== r.channels || (r.channels !== picture.channels && (r.channels !== 3 || !picture.device))) { failed++; continue; }
    if (r.channels !== picture.channels) s.dict.set(N('ColorSpace'), N('DeviceRGB')); // equal red, green and blue are the same grey
    s.updateContents(head.bytes); setPacking(s.dict, 'DCTDecode'); s.dict.delete(N('Decode'));
    s.dict.set(N('Width'), PDFNumber.of(job.toWidth)); s.dict.set(N('Height'), PDFNumber.of(job.toHeight));
    done++;
  }
  return { done, failed };
}

/** Objects the library reads or writes before it hands back control. Its own numbers (100 and 50) make a file with 80,000 objects wait for seconds on timers alone. */
const STEP = 500;
const SAVE = { useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false, objectsPerTick: STEP } as const; // no object streams: the check of the output has to see every object (ADR-015)

export async function shrinkPdf(cleaned: Uint8Array, opts: ShrinkOptions): Promise<ShrinkResult> {
  const limits: Limits = { ...DEFAULT_LIMITS, ...(opts.limits ?? {}) }; const t0 = Date.now();
  const tick = (): void => { if (opts.signal?.aborted || Date.now() - t0 >= limits.timeoutMs) throw new Stop('timeout'); };
  const pace = makePace(opts.pace, tick); let told: { notOptimised?: true } = {};
  try {
    tick();
    const input = cleaned.slice(); const doc = await PDFDocument.load(input, { updateMetadata: false, parseSpeed: STEP }); const ctx = doc.context; const pageCount = doc.getPageCount();
    const drawings: PageDrawings[] = []; let pictures = 0; let unwrapped = false; const left = { bytes: limits.maxInflatedBytes };
    for (const [, o] of ctx.enumerateIndirectObjects()) if (o instanceof PDFRawStream) { unwrapped = await packStream(o, left, pace) || unwrapped; await pace(); }
    // the reader of the pages knows Flate and no packing around it, so it gets the file as it is now
    if (opts.codec) await pageImages(unwrapped ? await doc.save(SAVE) : input, { limits: { ...limits, timeoutMs: Math.max(1, limits.timeoutMs - (Date.now() - t0)) }, drawings, ...(opts.pace ? { pace: opts.pace } : {}), ...(opts.signal ? { signal: opts.signal } : {}) });
    const places = await placesOf(doc, drawings, pace);
    for (const [from, to] of await mergeSame(doc, pace)) { const a = places.get(from); const b = places.get(to); if (a) places.set(to, b ? { w: Math.max(a.w, b.w), h: Math.max(a.h, b.h), large: a.large || b.large } : a); }
    if (opts.codec) { const r = await shrinkPictures(doc, places, opts.codec, pace, t0 + (opts.picturesMs ?? SETTINGS.picturesMs)); pictures = r.done; if (r.failed > 0 && r.done === 0) told = { notOptimised: true }; }
    const used = new Set<string>(); await reach(ctx.trailerInfo.Root, doc, used, pace);
    for (const [ref] of ctx.enumerateIndirectObjects()) { await pace(); if (!used.has(ref.tag)) ctx.delete(ref); }
    delete ctx.trailerInfo.Info;
    tick();
    const bytes = await doc.save(SAVE);
    tick();
    if (bytes.length >= cleaned.length) throw new Stop('nothing_to_shrink');
    if (await activeLeft(bytes, ctx.enumerateIndirectObjects().length, limits, tick, pace)) throw new Stop('verification_failed');
    const before = await opts.inspect(cleaned.slice()); const after = await opts.inspect(bytes.slice());
    if (after.pageCount !== pageCount || before.pageCount !== pageCount || after.hasJSActions || after.attachments !== 0 || after.pageTexts.length !== before.pageTexts.length || after.pageTexts.some((t, i) => t !== before.pageTexts[i])) throw new Stop('verification_failed');
    return { ok: true, bytes, pageCount, pictures, ...told };
  } catch (e) {
    const reason = (e as { reason?: unknown } | null)?.reason;
    return { ok: false, ...told, reason: e instanceof Stop ? e.reason : reason === 'timeout' ? 'timeout' : reason === 'verification_failed' ? 'verification_failed' : 'unreadable' };
  }
}
