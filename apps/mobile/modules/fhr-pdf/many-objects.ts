// Synthetic PDFs for the engine measurements (D4a H3 to H5): no content, only structure. Plain TypeScript, used by the app's engine self-test and by scripts/ci/engine-fixtures.mjs, so both sides build the same bytes.
const enc = (s: string): Uint8Array => { const out = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255; return out; };
const concat = (parts: Uint8Array[]): Uint8Array => { const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; } return out; };

class Builder {
  private parts: Uint8Array[] = []; private offsets: number[] = []; private len = 0;
  constructor() { this.push(enc('%PDF-1.4\n')); }
  private push(b: Uint8Array): void { this.parts.push(b); this.len += b.length; }
  add(dict: string, stream?: Uint8Array): void {
    this.offsets.push(this.len);
    const n = this.offsets.length;
    if (stream) { this.push(enc(`${n} 0 obj\n<< ${dict} /Length ${stream.length} >>\nstream\n`)); this.push(stream); this.push(enc('\nendstream\nendobj\n')); } else this.push(enc(`${n} 0 obj\n${dict}\nendobj\n`));
  }
  finish(): Uint8Array {
    const size = this.offsets.length + 1; const xrefAt = this.len;
    this.push(enc(`xref\n0 ${size}\n0000000000 65535 f \n${this.offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`));
    return concat(this.parts);
  }
}

/** A valid one-page document plus `extra` unreferenced tiny objects: over the strip's object limit it must be refused before it is walked. */
export function manyObjects(extra: number): Uint8Array {
  const b = new Builder();
  b.add('<< /Type /Catalog /Pages 2 0 R >>'); b.add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); b.add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>');
  for (let i = 0; i < extra; i++) b.add('<< /N 1 >>');
  return b.finish();
}

/** A valid one-page document with one unfiltered stream of `megabytes` MiB (zeros) that the page does not use: a large file that is cheap to build, for the memory measurement at the byte cap. */
export function bigFile(megabytes: number): Uint8Array {
  const b = new Builder();
  b.add('<< /Type /Catalog /Pages 2 0 R >>'); b.add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); b.add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>');
  b.add('/Type /XObject /Subtype /Image /Width 1024 /Height 1024 /ColorSpace /DeviceGray /BitsPerComponent 8', new Uint8Array(megabytes * 1024 * 1024));
  return b.finish();
}
