#!/usr/bin/env node
// Cuts rows off the top and the bottom of a screenshot (STORY-111: the install guide's pictures). Only what an Android screenshot is: 8-bit RGB or RGBA, not interlaced.
// Keeps no metadata chunk. usage: crop-png.mjs <in.png> <out.png> <rows off the top> <rows off the bottom>
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

const paeth = (a, b, c) => {
  const p = a + b - c;
  const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

export function cropPng(png, top, bottom) {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let ihdr;
  const idat = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    const type = png.toString('latin1', at + 4, at + 8);
    const data = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') ihdr = Buffer.from(data);
    if (type === 'IDAT') idat.push(data);
    at += length + 12;
  }
  if (!ihdr || idat.length === 0) throw new Error('no picture data');
  const width = ihdr.readUInt32BE(0);
  const height = ihdr.readUInt32BE(4);
  const [depth, colour, , , interlace] = ihdr.subarray(8);
  const bpp = colour === 6 ? 4 : colour === 2 ? 3 : 0;
  if (depth !== 8 || !bpp || interlace !== 0) throw new Error('only 8-bit RGB or RGBA without interlace');
  if (!Number.isInteger(top) || !Number.isInteger(bottom) || top < 0 || bottom < 0 || top + bottom >= height) throw new Error(`cannot cut ${top}+${bottom} rows from ${height}`);
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  if (raw.length !== height * (stride + 1)) throw new Error('picture data has the wrong size');
  // undo the row filters: each row may lean on the one above, so all rows down to the last one kept are read
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height - bottom; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new Error('unknown row filter');
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? pixels[y * stride + x - bpp] : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const c = y > 0 && x >= bpp ? pixels[(y - 1) * stride + x - bpp] : 0;
      const predict = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
      pixels[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + predict) & 255;
    }
  }
  const kept = height - top - bottom;
  const rows = Buffer.alloc(kept * (stride + 1)); // filter 0 on every row
  for (let y = 0; y < kept; y++) pixels.copy(rows, y * (stride + 1) + 1, (top + y) * stride, (top + y + 1) * stride);
  ihdr.writeUInt32BE(kept, 4);
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [from, to, top, bottom] = process.argv.slice(2);
  if (bottom === undefined) { process.stderr.write('usage: crop-png.mjs <in.png> <out.png> <top> <bottom>\n'); process.exit(2); }
  writeFileSync(to, cropPng(readFileSync(from), Number(top), Number(bottom)));
}
