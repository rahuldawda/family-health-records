// S5-A5 support code of the Android engines: base64 for the native bridge, the binary answer of the service, the packaging plugin and the self-test link plugin. Contract: docs/testing/s5/S5-A5.md.
import { describe, expect, it } from 'vitest';
import { decodeBase64, encodeBase64 } from '../modules/fhr-pdf/base64.ts';
import { parseInspect } from '../modules/fhr-pdf/inspect-format.ts';
import { bigFile, manyObjects } from '../modules/fhr-pdf/many-objects.ts';
import { GUAVA_PIN, PACKAGING_BLOCK, PACKAGING_MARKER, addPackaging } from '../plugins/with-pdfium-packaging.ts';
import { SELFTEST_HOST, selfTestIntentFilter } from '../plugins/with-engines-selftest-link.ts';

describe('STORY-006 base64 for the native bridge', () => {
  it('STORY-006 it round-trips every length from 0 to 9 bytes and a block of all byte values, and matches the standard encoding', () => {
    for (let n = 0; n < 10; n++) { const b = Uint8Array.from({ length: n }, (_v, i) => (i * 37 + 11) & 255); expect(encodeBase64(b)).toBe(Buffer.from(b).toString('base64')); expect([...decodeBase64(encodeBase64(b))]).toEqual([...b]); }
    const all = Uint8Array.from({ length: 70_000 }, (_v, i) => i & 255);
    expect(encodeBase64(all)).toBe(Buffer.from(all).toString('base64')); expect([...decodeBase64(encodeBase64(all))]).toEqual([...all]);
  });
  it('STORY-006 text that is not base64 is refused', () => { expect(() => decodeBase64('ab$d')).toThrow('bad_base64'); });
});

describe('STORY-006 the binary answer of the isolated service', () => {
  it('STORY-006 pages with their size and characters (UTF-16 unit and left, right, bottom, top) are read big-endian', () => {
    const buf = new DataView(new ArrayBuffer(4 + 2 * 20 + 2 * 18)); let o = 0;
    buf.setInt32(o, 2); o += 4;
    for (const [w, h, chars] of [[612, 792, [['H', 72, 80, 700, 712]]], [595, 842, [['\u00b5', 10, 16, 20, 32]]]] as const) {
      buf.setFloat64(o, w); buf.setFloat64(o + 8, h); buf.setInt32(o + 16, chars.length); o += 20;
      for (const [c, l, r, b, t] of chars) { buf.setUint16(o, c.charCodeAt(0)); buf.setFloat32(o + 2, l); buf.setFloat32(o + 6, r); buf.setFloat32(o + 10, b); buf.setFloat32(o + 14, t); o += 18; }
    }
    const r = parseInspect(new Uint8Array(buf.buffer));
    expect(r.pageCount).toBe(2);
    expect(r.pages[0]).toEqual({ page: 1, width: 612, height: 792, chars: [{ c: 'H', left: 72, right: 80, bottom: 700, top: 712 }] });
    expect(r.pages[1]!.chars[0]!.c).toBe('\u00b5');
  });
});

describe('STORY-006 synthetic PDFs for the measurements', () => {
  it('STORY-006 many-objects holds the requested number of extra objects, and the big file is a PDF of about the requested size', () => {
    const text = Buffer.from(manyObjects(50)).toString('latin1');
    expect(text.startsWith('%PDF-1.4')).toBe(true); expect(text.match(/ 0 obj\n/g)).toHaveLength(53); expect(text).toContain('/Size 54');
    const big = bigFile(1); expect(big.length).toBeGreaterThan(1024 * 1024); expect(big.length).toBeLessThan(1024 * 1024 + 2000);
  });
});

describe('STORY-006 the config plugins', () => {
  it('STORY-006 D3.1 the packaging block keeps the first libpdfium.so, does not strip it and ships no x86 library; adding it twice changes nothing', () => {
    expect(PACKAGING_BLOCK).toContain("pickFirsts.add('**/libpdfium.so')"); expect(PACKAGING_BLOCK).toContain("keepDebugSymbols.add('**/libpdfium.so')"); expect(PACKAGING_BLOCK).toContain("excludes.add('lib/x86/**')");
    expect(GUAVA_PIN).toBe('com.google.guava:guava:33.7.2-android'); expect(PACKAGING_BLOCK).toContain(`resolutionStrategy.force('${GUAVA_PIN}')`);
    const once = addPackaging('android {\n}\n'); expect(once).toContain(PACKAGING_MARKER); expect(addPackaging(once)).toBe(once);
  });
  it('STORY-006 the self-test link opens the E2E scheme with the self-test host only', () => {
    expect(selfTestIntentFilter().data).toEqual([{ $: { 'android:scheme': 'fhr-e2e', 'android:host': SELFTEST_HOST } }]); expect(SELFTEST_HOST).toBe('engines-selftest');
  });
});

describe('STORY-006 the self-test marker of the native module (security review of #74)', () => {
  it('STORY-006 the E2E config plugin writes the marker the native module checks, and the Kotlin checks the same name', async () => {
    const { SELFTEST_META } = await import('../plugins/with-engines-selftest-link.ts');
    const { readFileSync } = await import('node:fs');
    const kt = readFileSync(new URL('../modules/fhr-pdf/android/src/main/java/dev/fhr/pdf/FhrPdfModule.kt', import.meta.url), 'utf8');
    expect(kt).toContain(`"${SELFTEST_META}"`);
    for (const fn of ['writeReport', 'deviceInfo', 'startMemorySampling', 'stopMemorySampling', 'processHealth']) expect(kt, fn).toMatch(new RegExp(`AsyncFunction\\("${fn}"\\)[^\\n]*\\n\\s*(?:requireSelfTest\\(\\)|[^\\n]*\\n\\s*requireSelfTest\\(\\))`));
  });
  it('STORY-006 readFile is limited to the intake folder and temporary copies, and the answer cap is 32 MB', async () => {
    const { readFileSync } = await import('node:fs');
    const kt = readFileSync(new URL('../modules/fhr-pdf/android/src/main/java/dev/fhr/pdf/FhrPdfModule.kt', import.meta.url), 'utf8');
    expect(kt).toMatch(/AsyncFunction\("readFile"\)[\s\S]{0,400}mayRead\(path\)/); expect(kt).toContain('32 * 1024 * 1024');
  });
});

describe('STORY-006 the object preflight (before pdf-lib parses)', () => {
  it('STORY-006 it counts N G obj headers, not endobj, and stops over the limit; the web code for the same file is too_many_objects', async () => {
    const { countObjects } = await import('../modules/fhr-pdf/preflight.ts');
    expect((await countObjects(manyObjects(50), 1000))).toEqual({ count: 53, over: false });
    expect((await countObjects(manyObjects(100_500), 100_000)).over).toBe(true);
    expect((await countObjects(manyObjects(97), 100)).over).toBe(false); // 100 objects exactly is within the limit
    expect((await countObjects(manyObjects(98), 100)).over).toBe(true);
    expect((await countObjects(new Uint8Array(0), 10))).toEqual({ count: 0, over: false });
    expect((await countObjects(manyObjects(500), 100_000, 64)).count).toBe(503); // chunk edges do not lose or double a header
  });
});

describe('STORY-006 the Flate probe (before the strip inflates)', () => {
  it('STORY-006 a 64 MB Flate bomb is over the 50 MB budget, a small clean file and a file with no Flate stream are not, and a stream that is not Flate is skipped', async () => {
    const { inflatesOverBudget } = await import('../modules/fhr-pdf/preflight.ts');
    // @ts-expect-error plain ESM script shared with the web e2e
    const fx = await import('../../../fixtures/hostile/hostile-pdfs.mjs');
    expect(await inflatesOverBudget(fx.flateBomb(64), 50 * 1024 * 1024)).toBe(true);
    expect(await inflatesOverBudget(fx.flateBomb(8), 50 * 1024 * 1024)).toBe(false);
    expect(await inflatesOverBudget(fx.clean(3), 50 * 1024 * 1024)).toBe(false);
    expect(await inflatesOverBudget(fx.namesInStream('/JavaScript'), 50 * 1024 * 1024)).toBe(false); // an unfiltered stream: not Flate, skipped
    expect(await inflatesOverBudget(new Uint8Array(0), 10)).toBe(false);
  });
});

describe('STORY-006 base64 in slices that yield', () => {
  it('STORY-006 the sliced versions give exactly the bytes and the text of the plain ones, across slice edges', async () => {
    const { decodeBase64Async, encodeBase64Async } = await import('../modules/fhr-pdf/base64.ts');
    const data = Uint8Array.from({ length: 800_001 }, (_v, i) => (i * 131 + 7) & 255);
    const text = await encodeBase64Async(data);
    expect(text).toBe(encodeBase64(data));
    expect([...(await decodeBase64Async(text))]).toEqual([...data]);
    await expect(decodeBase64Async('ab$d')).rejects.toThrow('bad_base64');
    expect((await decodeBase64Async('')).length).toBe(0);
  });
});
