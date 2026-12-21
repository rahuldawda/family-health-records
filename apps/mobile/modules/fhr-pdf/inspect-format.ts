// The binary answer of the isolated service (PdfiumService.inspect), read in JavaScript. Pure, so it is tested under Vitest.
import type { PdfiumChar, ServicePage, ServiceResult } from './index.ts';

/** The service's answer: page count; per page its size in points, its character count and each character (UTF-16 unit and left, right, bottom, top as float32). Big-endian, as DataOutputStream writes it. */
export function parseInspect(bytes: Uint8Array): ServiceResult {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let o = 0;
  const pageCount = view.getInt32(o); o += 4;
  const pages: ServicePage[] = [];
  for (let page = 1; page <= pageCount; page++) {
    const width = view.getFloat64(o); const height = view.getFloat64(o + 8); const n = view.getInt32(o + 16); o += 20;
    const chars: PdfiumChar[] = new Array<PdfiumChar>(n);
    for (let k = 0; k < n; k++) {
      chars[k] = { c: String.fromCharCode(view.getUint16(o)), left: view.getFloat32(o + 2), right: view.getFloat32(o + 6), bottom: view.getFloat32(o + 10), top: view.getFloat32(o + 14) };
      o += 18;
    }
    pages.push({ page, width, height, chars });
  }
  return { pageCount, pages };
}
