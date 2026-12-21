// S5-A7 (STORY-001 AC3): the PDF of several photos, written here in plain TypeScript: one page per picture, the picture's own bytes inside (a JPEG as it is, a PNG's compressed data as it is), so nothing is decoded or
// re-encoded and no pixel changes. Pictures it cannot carry byte for byte (a WebP, a PNG with transparency, interlacing or no colour table support, a CMYK JPEG) are refused, never redrawn: `{ ok: false }`.
// A phone photo is stored with an EXIF "turn" tag that the clean takes off; the turn is kept as the page's /Rotate (0, 90, 180, 270), so the page shows upright and the pixels stay as they were.
// Pure, never throws, no logging.
export type BuildImage = { bytes: Uint8Array; mime: string; /** Degrees clockwise to show the picture upright (0, 90, 180, 270). */ rotate?: number };
export type BuildResult = { ok: true; bytes: Uint8Array } | { ok: false };

const PAGE_WIDTH = 595; // points: an A4 width; the height follows the picture
const NO: BuildResult = { ok: false };
const ascii = (s: string) => Uint8Array.from(s, (ch) => ch.charCodeAt(0) & 0xff);

interface Pic { width: number; height: number; dict: string; data: Uint8Array }

function jpegPic(b: Uint8Array): Pic | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1]!;
    if (m === 0xff) { i++; continue; }
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = (b[i + 2]! << 8) | b[i + 3]!;
    if (len < 2 || i + 2 + len > b.length) return null;
    if (m === 0xc0 || m === 0xc1 || m === 0xc2) {
      if (len < 8) return null;
      const bits = b[i + 4]!; const height = (b[i + 5]! << 8) | b[i + 6]!; const width = (b[i + 7]! << 8) | b[i + 8]!; const comps = b[i + 9]!;
      if (bits !== 8 || width < 1 || height < 1) return null;
      const space = comps === 1 ? '/DeviceGray' : comps === 3 ? '/DeviceRGB' : null; // CMYK files are often stored inverted: not carried
      if (!space) return null;
      return { width, height, dict: `/ColorSpace ${space} /BitsPerComponent 8 /Filter /DCTDecode`, data: b };
    }
    if (m === 0xda || m === 0xd9) return null; // the scan began with no frame header
    i += 2 + len;
  }
  return null;
}

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
function pngPic(b: Uint8Array): Pic | null {
  if (b.length < 33 || !PNG_SIG.every((v, k) => b[k] === v)) return null;
  const u32 = (at: number) => ((b[at]! * 0x1000000) + ((b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!));
  let width = 0; let height = 0; let depth = 0; let ctype = -1; let interlace = 1; let plte: Uint8Array | null = null; const idat: Uint8Array[] = [];
  let i = 8; let sawEnd = false;
  while (i + 12 <= b.length) {
    const len = u32(i); const type = String.fromCharCode(b[i + 4]!, b[i + 5]!, b[i + 6]!, b[i + 7]!);
    if (i + 12 + len > b.length) return null;
    const body = b.subarray(i + 8, i + 8 + len);
    if (type === 'IHDR') { if (len !== 13) return null; width = u32(i + 8); height = u32(i + 12); depth = body[8]!; ctype = body[9]!; interlace = body[12]!; }
    else if (type === 'PLTE') plte = body;
    else if (type === 'IDAT') idat.push(body);
    else if (type === 'IEND') { sawEnd = true; break; }
    i += 12 + len;
  }
  if (!sawEnd || width < 1 || height < 1 || interlace !== 0 || idat.length === 0) return null;
  const okDepth = ctype === 0 ? [1, 2, 4, 8, 16].includes(depth) : ctype === 2 ? [8, 16].includes(depth) : ctype === 3 ? [1, 2, 4, 8].includes(depth) : false; // 4 and 6 have an alpha channel
  if (!okDepth) return null;
  const colors = ctype === 2 ? 3 : 1;
  let space = ctype === 2 ? '/DeviceRGB' : '/DeviceGray';
  if (ctype === 3) {
    if (!plte || plte.length === 0 || plte.length % 3 !== 0) return null;
    space = `[/Indexed /DeviceRGB ${plte.length / 3 - 1} <${Array.from(plte, (v) => v.toString(16).padStart(2, '0')).join('')}>]`;
  }
  const total = idat.reduce((n, c) => n + c.length, 0); const data = new Uint8Array(total); let at = 0;
  for (const c of idat) { data.set(c, at); at += c.length; }
  return { width, height, dict: `/ColorSpace ${space} /BitsPerComponent ${depth} /Filter /FlateDecode /DecodeParms << /Predictor 15 /Colors ${colors} /BitsPerComponent ${depth} /Columns ${width} >>`, data };
}

/** Builds one PDF, one page per picture, in the given order. */
export function buildPhotoPdf(images: readonly BuildImage[]): BuildResult {
  try {
    if (!Array.isArray(images) || images.length === 0) return NO;
    const pics: Pic[] = [];
    for (const im of images) {
      const p = im.mime === 'image/jpeg' ? jpegPic(im.bytes) : im.mime === 'image/png' ? pngPic(im.bytes) : null;
      if (!p) return NO;
      pics.push(p);
    }
    const parts: Uint8Array[] = []; const offsets: number[] = []; let size = 0;
    const push = (u: Uint8Array) => { parts.push(u); size += u.length; };
    const text = (s: string) => push(ascii(s));
    text('%PDF-1.4\n');
    const obj = (n: number, body: string | (() => void)) => { offsets[n] = size; text(`${n} 0 obj\n`); if (typeof body === 'string') text(body); else body(); text('\nendobj\n'); };
    const count = pics.length;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${count} /Kids [${pics.map((_, k) => `${3 + k * 3} 0 R`).join(' ')}] >>`);
    pics.forEach((p, k) => {
      const page = 3 + k * 3; const content = page + 1; const image = page + 2;
      const w = PAGE_WIDTH; const h = Math.max(1, Math.round((PAGE_WIDTH * p.height) / p.width));
      const turn = images[k]!.rotate; const rotate = turn === 90 || turn === 180 || turn === 270 ? ` /Rotate ${turn}` : '';
      obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}]${rotate} /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${content} 0 R >>`);
      const draw = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
      obj(content, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
      obj(image, () => { text(`<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} ${p.dict} /Length ${p.data.length} >>\nstream\n`); push(p.data); text('\nendstream'); });
    });
    const xref = size; const last = 2 + count * 3;
    text(`xref\n0 ${last + 1}\n0000000000 65535 f \n`);
    for (let n = 1; n <= last; n++) text(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
    text(`trailer\n<< /Size ${last + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(size); let at = 0;
    for (const u of parts) { out.set(u, at); at += u.length; }
    return { ok: true, bytes: out };
  } catch {
    return NO;
  }
}

/** The clockwise turn that shows a picture with this EXIF orientation upright. A mirrored orientation is turned like its unmirrored one (the mirror is not undone). */
export function rotationOf(orientation: number): 0 | 90 | 180 | 270 {
  return orientation === 3 || orientation === 4 ? 180 : orientation === 6 || orientation === 5 ? 90 : orientation === 8 || orientation === 7 ? 270 : 0;
}
