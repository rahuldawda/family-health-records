// The fixtures the engine decisions are made on (S5-A5, D4a H2): the same names on the web side (engine-decisions.mjs, Node) and on the emulator (the app's engine self-test, which gets them from
// write-engine-fixtures.mjs). The files come from fixtures/hostile/hostile-pdfs.mjs: synthetic, no real data. `keepPages` is what the strip is asked to keep.
import * as fx from '../../fixtures/hostile/hostile-pdfs.mjs';

const enc = (s) => new TextEncoder().encode(s);
/** A valid one-page document followed by `extra` unreferenced tiny objects: over the strip's object limit it must be refused before it is walked (H5). */
function manyObjects(extra) {
  const parts = [enc('%PDF-1.4\n')]; const offsets = []; let len = parts[0].length;
  const add = (body) => { const b = enc(`${offsets.length + 1} 0 obj\n${body}\nendobj\n`); offsets.push(len); len += b.length; parts.push(b); };
  add('<< /Type /Catalog /Pages 2 0 R >>'); add('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'); add('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>');
  for (let i = 0; i < extra; i++) add('<< /N 1 >>');
  const xref = [`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
  parts.push(enc(xref), enc(`trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${len}\n%%EOF\n`));
  const out = new Uint8Array(parts.reduce((n, b) => n + b.length, 0)); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; }
  return out;
}

export const FIXTURES = {
  'clean-3': { make: () => fx.clean(3) },
  'hostile-e1': { make: () => fx.hostileE1(), keepPages: [1, 3] },
  'font-matrix-canary': { make: () => fx.fontMatrixCanary() },
  encrypted: { make: () => fx.encrypted() },
  'not-pdf': { make: () => fx.notPdf() },
  truncated: { make: () => fx.truncated() },
  'flate-bomb': { make: () => fx.flateBomb(64) },
  'many-pages-201': { make: () => fx.manyPages(201) },
  'names-in-stream': { make: () => fx.namesInStream('/JavaScript') },
  'names-in-flate-stream': { make: () => fx.namesInFlateStream('/JavaScript') },
  'many-objects': { make: () => manyObjects(100_500) },
};
// The fixtures of D4a H5 (caps): the self-test times these and records whether the app stayed alive and nothing was stored.
export const CAP_FIXTURES = ['flate-bomb', 'many-objects'];
