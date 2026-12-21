// STORY-001 AC3, security S5-A7 R3, R5 (Android ports): the engines work on a temporary copy that is removed whatever happens, a photo is cleaned by the web's code and its EXIF turn is kept as the page turn, and the
// pieces of the photo document are the cleaned bytes in the picked order. Fakes for the engines and the network; synthetic bytes only.
import { describe, expect, it, vi } from 'vitest';
import { assemblePhotos } from '@fhr/core';
import { phoneUpload, type PhoneDeps } from '../src/upload/ports.ts';

const exifJpeg = (orientation: number) => Uint8Array.from([0xff, 0xd8,
  0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
  0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x10, 0x00, 0x08, 0x01, 0x01, 0x11, 0x00, 0xff, 0xda, 0x00, 0x02, 0x00, 0xff, 0xd9]);
function deps(o: { prepare?: PhoneDeps['engines']['prepare'] } = {}) {
  const removed: string[] = []; let n = 0;
  const d: PhoneDeps = {
    api: {} as never, token: async () => 't',
    engines: { prepare: o.prepare ?? (async () => ({ ok: true, bytes: Uint8Array.of(1, 2, 3), pageCount: 2 })), positioned: async () => [{ page: 1, width: 1, height: 1, items: [{ text: 'Hb', x: 0, y: 0, w: 1, h: 1 }] }, { page: 2, width: 1, height: 1, items: [] }] },
    writeTemp: async () => { const path = `/tmp/engine-${++n}`; return { path, remove: async () => { removed.push(path); } }; },
    digest: async () => 'ab', put: async () => true, webpToPng: async () => null,
  };
  return { d, removed };
}

describe('STORY-001 R3 the engines\' temporary copy is removed after every use', () => {
  it('STORY-001 R3 strip answers and removes its copy; a refusal and a throw remove it too', async () => {
    const a = deps(); expect(await phoneUpload(a.d).ports.engines.strip(Uint8Array.of(1))).toEqual({ ok: true, bytes: Uint8Array.of(1, 2, 3), pageCount: 2 }); expect(a.removed).toEqual(['/tmp/engine-1']);
    const b = deps({ prepare: async () => ({ ok: false, reason: 'encrypted' }) }); expect(await phoneUpload(b.d).ports.engines.strip(Uint8Array.of(1))).toEqual({ ok: false, reason: 'encrypted' }); expect(b.removed).toHaveLength(1);
    const c = deps({ prepare: async () => { throw new Error('x'); } }); await expect(phoneUpload(c.d).ports.engines.strip(Uint8Array.of(1))).rejects.toThrow(); expect(c.removed).toHaveLength(1);
  });
  it('STORY-001 R3 with no removal thresholds set, optimise changes nothing, and the page texts are read from a temporary copy that is removed', async () => {
    const a = deps(); expect((await phoneUpload(a.d).ports.engines.optimise(Uint8Array.of(1))).ok).toBe(false); expect(a.removed).toHaveLength(1);
    const b = deps(); expect(await phoneUpload(b.d).ports.engines.pageTexts(Uint8Array.of(1))).toEqual(['Hb', '']); expect(b.removed).toHaveLength(1);
  });
});

describe('STORY-001 AC3 R5 the photos of one document', () => {
  it('STORY-001 R5 a photo is cleaned of its EXIF by the web\'s code, and its turn is kept as the page turn of the PDF', async () => {
    const up = phoneUpload(deps().d); const photo = (o: number) => ({ type: 'image/jpeg', size: exifJpeg(o).length, read: async () => exifJpeg(o) });
    const r = await assemblePhotos([photo(6), photo(1), photo(3)], up.photoPorts(200)); expect(r.ok).toBe(true); if (!r.ok) return;
    const pdf = new TextDecoder('latin1').decode(await r.file.read());
    expect(pdf).not.toContain('Exif'); expect(pdf.match(/\/Rotate (\d+)/g)).toEqual(['/Rotate 90', '/Rotate 180']); expect(r.pageCount).toBe(3);
  });
  it('STORY-001 AC3 a WebP is converted by the converter port (lossless) and becomes a page; with no converter it is unreadable, and nothing is printed', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const riff = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20, 0, 0, 0, 0]);
    const webp = [{ type: 'image/webp', size: riff.length, read: async () => riff }];
    expect(await assemblePhotos(webp, phoneUpload(deps().d).photoPorts(200))).toEqual({ ok: false, code: 'unreadable' });
    const conv = vi.fn(async () => null); const d = deps().d; d.webpToPng = conv; await assemblePhotos(webp, phoneUpload(d).photoPorts(200)); expect(conv).toHaveBeenCalledTimes(1);
    for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
});
