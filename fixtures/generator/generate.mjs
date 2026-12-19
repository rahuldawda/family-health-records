// Usage: node generate.mjs [--out <dir>]   (default: ../reports)
// Deterministic: fixed seeds, fixed PDF dates, no wall-clock or random input.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { Fixture, PW, PH } from './builder.mjs';
import { FIXTURES as BASE } from './defs.mjs';
import { FIXTURES2, PROFILES, PROFILED } from './defs2.mjs';
const FIXTURES = [...BASE, ...FIXTURES2];
import { renderOps, postProcess, mulberry32, hashSeed } from './raster.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const argOut = process.argv.indexOf('--out');
const outRoot = path.resolve(argOut > 0 ? process.argv[argOut + 1] : path.join(here, '..', 'reports'));
const FIXED_DATE = new Date('2026-01-01T00:00:00Z');

async function newPdf(title) {
  const pdf = await PDFDocument.create({ updateMetadata: false });
  pdf.setTitle(title); pdf.setProducer('fixtures-generator'); pdf.setCreator('fixtures-generator');
  pdf.setCreationDate(FIXED_DATE); pdf.setModificationDate(FIXED_DATE);
  return pdf;
}

async function digitalPdf(fx) {
  const pdf = await newPdf(fx.id);
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (const p of fx.pages) {
    const page = pdf.addPage([PW, PH]);
    for (const o of p.ops) {
      if (o.t === 'text') page.drawText(o.s, { x: o.x, y: PH - o.y - o.size * 0.8, size: o.size, font: o.bold ? bold : reg, color: rgb(o.gray, o.gray, o.gray) });
      else if (o.t === 'line') page.drawLine({ start: { x: o.x1, y: PH - o.y1 }, end: { x: o.x2, y: PH - o.y2 }, thickness: o.w, color: rgb(o.gray, o.gray, o.gray) });
      else if (o.t === 'rect') {
        const opt = { x: o.x, y: PH - o.y - o.h, width: o.w, height: o.h };
        if (o.fill != null) opt.color = rgb(o.fill, o.fill, o.fill);
        if (o.stroke != null) { opt.borderColor = rgb(o.stroke, o.stroke, o.stroke); opt.borderWidth = o.sw; }
        page.drawRectangle(opt);
      }
    }
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

function rasterPage(fx, p, idx, r = fx.def.raster) {
  const rand = mulberry32(hashSeed(`${fx.id}:${idx}`));
  const base = renderOps(p.ops, r.S, rand);
  return postProcess(base, r, rand);
}
const toJpeg = (img, q) => Buffer.from(jpeg.encode({ data: img.data, width: img.W, height: img.H }, q).data);
function toPng(img) {
  const png = new PNG({ width: img.W, height: img.H });
  png.data = Buffer.from(img.data);
  return PNG.sync.write(png, { colorType: 0, inputColorType: 6, inputHasAlpha: true, deflateLevel: 9 });
}

async function scannedPdf(fx, r = fx.def.raster) {
  const pdf = await newPdf(fx.id);
  for (let i = 0; i < fx.pages.length; i++) {
    const img = await pdf.embedJpg(toJpeg(rasterPage(fx, fx.pages[i], i, r), r.quality));
    pdf.addPage([PW, PH]).drawImage(img, { x: 0, y: 0, width: PW, height: PH });
  }
  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}

fs.mkdirSync(outRoot, { recursive: true });
const seen = new Set();
for (const def of FIXTURES) {
  if (seen.has(def.id)) throw new Error(`duplicate id ${def.id}`);
  seen.add(def.id);
  const fx = new Fixture(def);
  def.build(fx);
  fx.finish();
  const dir = path.join(outRoot, def.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let file, buf;
  if (def.source === 'digital_pdf') { file = 'report.pdf'; buf = await digitalPdf(fx); }
  else if (def.source === 'scanned_pdf') { file = 'report.pdf'; buf = await scannedPdf(fx); }
  else {
    const img = rasterPage(fx, fx.pages[0], 0);
    if (def.raster.format === 'png') { file = 'report.png'; buf = toPng(img); } else { file = 'report.jpg'; buf = toJpeg(img, def.raster.quality); }
  }
  fs.writeFileSync(path.join(dir, file), buf);
  fs.writeFileSync(path.join(dir, 'expected.json'), JSON.stringify(fx.expected(), null, 2) + '\n');
  if (PROFILED.includes(def.id)) {
    fs.mkdirSync(path.join(dir, 'degraded'));
    for (const [name, prof] of Object.entries(PROFILES)) {
      const r = { ...def.raster, ...prof, S: def.raster.S * prof.sMul, quality: 55, speckles: prof.speckles ?? def.raster.speckles };
      const out = path.join(dir, 'degraded', name);
      if (def.source === 'scanned_pdf') fs.writeFileSync(`${out}.pdf`, await scannedPdf(fx, r));
      else fs.writeFileSync(`${out}.jpg`, toJpeg(rasterPage(fx, fx.pages[0], 0, r), r.quality));
    }
  }
  console.log(`${def.id}  ${file}  ${(buf.length / 1024).toFixed(0)} KB  pages=${fx.pages.length} values=${fx.values.length}`);
}
console.log(`generated ${FIXTURES.length} fixtures into ${outRoot}`);
