// STORY-111: scripts/ci/crop-png.mjs cuts the bars off the install guide's screenshots. Run: node --test scripts/ci/crop-png.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { cropPng } from './crop-png.mjs';

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const head = Buffer.alloc(4); head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4); tail.writeUInt32BE(crc32(body));
  return Buffer.concat([head, body, tail]);
};
/** a 2 pixel wide RGB picture whose row y is filtered with filters[y]; every byte of row y is 10*y+x */
function picture(filters, interlace = 0) {
  const stride = 6;
  const px = (y, x) => (y < 0 || x < 0 ? 0 : 10 * y + x);
  const rows = filters.map((f, y) => {
    const out = [f];
    for (let x = 0; x < stride; x++) {
      const a = px(y, x - 3), b = px(y - 1, x), c = px(y - 1, x - 3);
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const predict = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      out.push((px(y, x) - predict) & 255);
    }
    return Buffer.from(out);
  });
  const ihdr = Buffer.from([0, 0, 0, 2, 0, 0, 0, filters.length, 8, 2, 0, 0, interlace]);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('tEXt', Buffer.from('k\0v')), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

test('STORY-111 the rows kept are the rows of the picture, whatever filter they were written with', () => {
  const out = cropPng(picture([0, 1, 2, 3, 4, 4]), 2, 1);
  assert.equal(out.readUInt32BE(16), 2);
  assert.equal(out.readUInt32BE(20), 3);
  const at = out.indexOf('IDAT');
  const raw = inflateSync(out.subarray(at + 4, at + 4 + out.readUInt32BE(at - 4)));
  assert.deepEqual([...raw], [2, 3, 4].flatMap((y) => [0, 0, 1, 2, 3, 4, 5].map((v, i) => (i === 0 ? 0 : 10 * y + v))));
  assert.equal(out.includes('tEXt'), false, 'no metadata is carried over');
});

test('STORY-111 a picture it cannot cut safely is refused', () => {
  assert.throws(() => cropPng(Buffer.from('not a picture at all'), 0, 0), /not a PNG/);
  assert.throws(() => cropPng(picture([0, 0]), 1, 1), /cannot cut/);
  assert.throws(() => cropPng(picture([0, 0], 1), 0, 0), /interlace/);
});
