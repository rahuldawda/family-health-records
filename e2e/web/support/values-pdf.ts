// STORY-108 (qa-lead): tiny synthetic lab reports for the web e2e. A real Helvetica text layer that PDF.js reads; a page can also paint a page picture in horizontal strips, or be a picture with no text at all
// (a scanned page). Nothing of a real document.
export interface PdfPage { rows?: [string, string, string, string][]; strips?: number }

export function valuesPdf(pages: PdfPage[], o: { date?: string; producer?: string } = {}): Buffer {
  const objs: string[] = [];
  const add = (body: string): number => objs.push(body);
  add('<< /Type /Catalog /Pages 2 0 R >>'); add('PAGES');
  const font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const image = add('<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 1 >>\nstream\n\xfe\nendstream');
  const text = (x: number, y: number, s: string) => `BT /F1 11 Tf ${x} ${y} Td (${s.replace(/[\\()]/g, '\\$&')}) Tj ET`;
  const kids = pages.map((p, n) => {
    const ops: string[] = [];
    for (let i = 0; i < (p.strips ?? 0); i++) ops.push(`q 595 0 0 ${842 / p.strips!} 0 ${i * (842 / p.strips!)} cm /Im Do Q`);
    if (p.rows) {
      ops.push(text(50, 800, 'Laboratory Report')); // a title the app does not know makes every value under it wait (parse.ts, holdUnderUnknown)
      if (n === 0 && o.date) ops.push(text(50, 780, `Report Date: ${o.date}`));
      ops.push(text(50, 762, 'Patient Name: Alpha Synthetic')); // without a name every value waits (certain-file.ts)
      [['Test', 'Result', 'Unit', 'Reference Range'], ...p.rows].forEach((r, i) => r.forEach((c, k) => ops.push(text([50, 250, 340, 440][k]!, 740 - i * 22, c))));
    }
    const content = ops.join('\n');
    const c = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    return add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${font} 0 R >> /XObject << /Im ${image} 0 R >> >> /Contents ${c} 0 R >>`);
  });
  objs[1] = `<< /Type /Pages /Count ${kids.length} /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] >>`;
  const info = add(`<< /Producer (${o.producer ?? 'Example Writer'}) >>`);
  let out = '%PDF-1.7\n'; const at: number[] = [];
  objs.forEach((b, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${b}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

export const CBC: [string, string, string, string][] = [
  ['Hemoglobin', '13.2', 'g/dL', '13.0 - 17.0'],
  ['Platelet Count', '142', '10^3/uL', '150 - 410'],
  ['MCV', '87.2', 'fL', '83.0 - 101.0'],
];
