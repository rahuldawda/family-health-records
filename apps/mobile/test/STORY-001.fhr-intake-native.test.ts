// STORY-001 / security S5-A7 R2 (Android): the JavaScript wrapper and the source of the native `copyIntake` module (apps/mobile/modules/fhr-intake). The Kotlin itself runs on a device: its behaviour (cap + 1 bytes leaves no
// file, own authorities refused, a name like ../x never reaching the path, a PDF declared as image/jpeg judged by its bytes, HEIC refused) is android-qa's instrumented `STORY-001.copyIntake`; here the shapes and the rules that can be read.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { createFhrIntake, parseCopyAnswer, parseWebpAnswer } from '../modules/fhr-intake/port.ts';

const raw = { copyIntake: vi.fn(), webpToPng: vi.fn(), readInbox: vi.fn(), removeInbox: vi.fn(), sweepInbox: vi.fn() };
const fhrIntake = createFhrIntake(() => raw);

const kt = (name: string) => readFileSync(new URL(`../modules/fhr-intake/android/src/main/java/dev/fhr/intake/${name}`, import.meta.url), 'utf8');

describe('STORY-001 R2 the wrapper keeps only the documented answers', () => {
  it('STORY-001 R2 a success has a path, a size and a kind and nothing else; a stray name or uri field is dropped', () => {
    const r = parseCopyAnswer({ ok: true, path: '/data/user/0/dev.fhr.app/files/inbox/0b1c', size: 1234, kind: 'pdf', name: 'CANARY-name.pdf', uri: 'content://x/CANARY' });
    expect(r).toEqual({ ok: true, path: '/data/user/0/dev.fhr.app/files/inbox/0b1c', size: 1234, kind: 'pdf' });
    expect(JSON.stringify(r)).not.toMatch(/CANARY/);
  });
  it.each(['too_large', 'unreadable', 'unsupported_type', 'heic'])('STORY-001 R2 the refusal %s passes through', (code) => { expect(parseCopyAnswer({ ok: false, code })).toEqual({ ok: false, code }); });
  it.each([null, undefined, 5, 'x', {}, { ok: true }, { ok: true, path: 'relative', size: 5, kind: 'pdf' }, { ok: true, path: '/a', size: 0, kind: 'pdf' }, { ok: true, path: '/a', size: 5, kind: 'heic' }, { ok: false, code: 'weird' }])('STORY-001 R2 %j is unreadable', (a) => { expect(parseCopyAnswer(a)).toEqual({ ok: false, code: 'unreadable' }); });
  it('STORY-001 R2 a missing module is loaded lazily and rejects at the call, not at import', async () => {
    const missing = createFhrIntake(() => { throw new Error('module not found'); });
    await expect(missing.copyIntake('content://p/1', 1)).rejects.toThrow('module not found');
  });
  it('STORY-001 R2 the port calls the module, loads it once on first use, reads the inbox copy as bytes, and passes remove and sweep through', async () => {
    raw.copyIntake.mockResolvedValue({ ok: true, path: '/data/x/files/inbox/a', size: 3, kind: 'png' });
    expect(await fhrIntake.copyIntake('content://p/1', 100)).toEqual({ ok: true, path: '/data/x/files/inbox/a', size: 3, kind: 'png' });
    expect(raw.copyIntake).toHaveBeenCalledWith('content://p/1', 100);
    raw.readInbox.mockResolvedValue('JVBERi0='); expect([...(await fhrIntake.readInbox('/data/x/files/inbox/a'))]).toEqual([...new TextEncoder().encode('%PDF-')]);
    await fhrIntake.removeInbox('/p'); await fhrIntake.sweepInbox(); expect(raw.removeInbox).toHaveBeenCalledWith('/p'); expect(raw.sweepInbox).toHaveBeenCalledTimes(1);
  });
});

describe('STORY-001 R2 the Kotlin source follows the security plan', () => {
  const module = kt('IntakeEngine.kt'); const expoModule = kt('FhrIntakeModule.kt'); const sniff = kt('Sniff.kt');
  it('STORY-001 R2 content:// only, our own authority refused, a random UUID name with no extension, into files/inbox', () => {
    expect(module).toContain('uri.scheme != "content"'); expect(module).toContain('isOwnAuthority(uri.authority)'); expect(module).toContain('startsWith("$own.")');
    expect(module).toContain('File(inboxDir(), UUID.randomUUID().toString())'); expect(module).toContain('File(context.getFilesDir(), "inbox")');
  });
  it('STORY-001 R2 the cap is counted while copying, and a partial file is deleted', () => {
    expect(module).toMatch(/total \+= n\s*\n\s*if \(total > maxBytes\) \{ sink\.close\(\); target\.delete\(\); return refuse\("too_large"\) \}/);
    expect(module).not.toMatch(/OpenableColumns|DISPLAY_NAME|\.available\(\)|\.length\(\)\s*>/);
  });
  it('STORY-001 R2 no persistable grant, no name, no uri in the answer, no logging', () => {
    expect(module).not.toMatch(/takePersistableUriPermission|OpenableColumns|DISPLAY_NAME|Log\.|println\(|printStackTrace|getType\(|mimeType/);
    expect(module).toMatch(/mapOf\("ok" to true, "path" to target\.absolutePath, "size" to total\.toInt\(\), "kind" to kind\)/);
  });
  it('STORY-001 R2 R6 the type comes from the first bytes: PDF, JPEG, PNG, WebP; HEIC has its own code; anything else is refused', () => {
    for (const s of ['"%PDF-"', '0xff && at(1) == 0xd8 && at(2) == 0xff', '"RIFF"', '"WEBP"', '"ftyp"', 'HEIF_BRANDS', '"mif1"', 'UNSUPPORTED']) expect(sniff, s).toContain(s);
    expect(module).toContain('kind == Sniff.HEIC'); expect(module).toContain('refuse("heic")'); expect(module).toContain('refuse("unsupported_type")');
  });
  it('STORY-001 R2 R3 readInbox and removeInbox only touch a file directly inside files/inbox, and sweepInbox empties it', () => {
    expect(module).toContain('file.parentFile == dir'); expect(module).toContain('canonicalFile'); expect(expoModule).toMatch(/AsyncFunction\("sweepInbox"\)/); expect(module).toContain('internal fun sweepInbox()');
  });
  it('STORY-001 R2 the module needs no permission and declares no component', () => {
    const manifest = readFileSync(new URL('../modules/fhr-intake/android/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
    expect(manifest).not.toMatch(/<uses-permission|<permission|<activity|<service|<receiver|<provider/);
  });
});

describe('STORY-001 R2 WebP to PNG (lossless, inside files/inbox)', () => {
  it('STORY-001 R2 the port asks the module with the cap and keeps only path and size, or a documented code', async () => {
    raw.webpToPng.mockResolvedValue({ ok: true, path: '/data/x/files/inbox/b', size: 900, name: 'CANARY.webp', uri: 'content://CANARY' });
    const r = await fhrIntake.webpToPng('/data/x/files/inbox/a', 5000);
    expect(r).toEqual({ ok: true, path: '/data/x/files/inbox/b', size: 900 }); expect(JSON.stringify(r)).not.toMatch(/CANARY/); expect(raw.webpToPng).toHaveBeenCalledWith('/data/x/files/inbox/a', 5000);
    for (const code of ['too_large', 'unreadable', 'unsupported_type']) expect(parseWebpAnswer({ ok: false, code })).toEqual({ ok: false, code });
    for (const a of [null, 3, {}, { ok: true, path: 'rel', size: 5 }, { ok: true, path: '/a', size: 0 }, { ok: false, code: 'heic' }]) expect(parseWebpAnswer(a)).toEqual({ ok: false, code: 'unreadable' });
  });
  it('STORY-001 R2 the Kotlin works only on a WebP copy inside files/inbox, checks the size before decoding, counts the PNG against the cap, and removes the WebP', () => {
    const k = kt('IntakeEngine.kt');
    for (const s of ['inboxFile(path) ?: return refuse("unreadable")', 'Sniff.kind(head, if (n < 0) 0 else n) != Sniff.WEBP', 'inJustDecodeBounds = true', 'MAX_DECODE_PIXELS', 'CompressFormat.PNG, 100', 'if (sink.over) { target.delete(); return refuse("too_large") }', 'source.delete()', 'File(inboxDir(), UUID.randomUUID().toString())']) expect(k, s).toContain(s);
    expect(k).not.toMatch(/ExifInterface|CompressFormat\.(JPEG|WEBP)|Log\./);
    expect(k).toMatch(/return mapOf\("ok" to true, "path" to target\.absolutePath, "size" to sink\.count\.toInt\(\)\)/);
  });
});

describe('STORY-001 R2 the engine is apart from the Expo module (android-qa builds it with a Context)', () => {
  it('STORY-001 R2 IntakeEngine(context) holds the work, FhrIntakeModule only delegates, and nothing new is exposed to JavaScript', () => {
    const engine = kt('IntakeEngine.kt'); const module = kt('FhrIntakeModule.kt');
    expect(engine).toContain('internal class IntakeEngine(private val context: Context)');
    for (const fn of ['copyIntake', 'webpToPng', 'readInbox', 'removeInbox', 'sweepInbox', 'inboxDir', 'inboxFile']) expect(engine, fn).toMatch(new RegExp(`internal fun ${fn}\\(`));
    expect(engine).not.toMatch(/expo\.modules|appContext/);
    expect([...module.matchAll(/AsyncFunction\("(\w+)"\)/g)].map((m) => m[1])).toEqual(['copyIntake', 'readInbox', 'webpToPng', 'removeInbox', 'sweepInbox']);
    expect(module).not.toMatch(/File\(|FileInputStream|BitmapFactory|openInputStream/);
  });
});
