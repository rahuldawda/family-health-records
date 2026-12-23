// STORY-001 AC1, AC3 and security S5-A7 R1, R6, R7.3 (Android): the system pickers, no storage or media permission, no persistent grant, and the app lock across the picker.
// Module under test: apps/mobile/src/upload/picker.ts
//   PICKER_FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']      PICKER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']   (HEIC is not offered; the byte sniff of intake.ts is the rule)
//   pickFiles(port, kind: 'file' | 'photos') -> Promise<{ ok: true, uris: string[] } | { ok: false, cancelled: true } | { ok: false, code: 'unreadable' }>
//     port: { getDocumentAsync(options) -> { canceled: boolean, assets?: { uri: string, name?: string, mimeType?: string, size?: number }[] } }  (expo-document-picker, or our own module with the same shape)
//     The call passes EXACTLY { type: <the list above>, multiple: kind === 'photos', copyToCacheDirectory: false } and nothing else (the picker's own cache copy has no size limit and is never deleted). The answer holds the URIS ONLY:
//     the display names, the MIME types and the sizes the picker reports are dropped (the bytes decide, the copy measures), and a throw or a malformed answer is { ok: false, code: 'unreadable' }. Several files in a 'file' pick
//     are kept as the picker gave them; no uri is logged. Cancelled is { ok: false, cancelled: true }: nothing is created.
//   afterPicker({ locked, picked }) -> { next: 'lock' } | { next: 'continue' } | { next: 'cancelled' }   (R7.3) picked is the result of pickFiles. Locked first: the lock screen shows and no upload screen draws; the copies are not read until unlock.
//   uploadScreenFor(phase) -> ScreenName: 'choose' | 'person' | 'pages' | 'working' | 'review' | 'saved' | 'refused' are the screens addReport, whoIsThisFor, yourPages, gettingReady, checkBeforeSaving, saved and addReport
//     (the refusal shows in the choose screen's place), and every one of them draws behind FLAG_SECURE (isSecureScreen); an unknown phase is not a screen and is never "not secure by mistake": it throws.
// Config (R1.2): apps/mobile/app.config.ts blocks android.permission.ACCESS_MEDIA_LOCATION and requests none of READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE, READ_MEDIA_*, READ_MEDIA_VISUAL_USER_SELECTED, MANAGE_EXTERNAL_STORAGE,
// ACCESS_MEDIA_LOCATION; and no source or Android file of the app calls takePersistableUriPermission (R1.3). Contract: docs/testing/s5/S5-A7.md.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import config from '../app.config.ts';
import { isSecureScreen } from '../src/secure-screens.ts';
import { PICKER_FILE_TYPES, PICKER_PHOTO_TYPES, afterPicker, pickFiles, uploadScreenFor } from '../src/upload/picker.ts';

const asset = (n: number) => ({ uri: `content://com.android.providers.media.documents/document/image%3A${n}`, name: `CANARY-name-${n}.jpg`, mimeType: 'image/jpeg', size: 10 * n });
const port = (answer: unknown) => ({ getDocumentAsync: vi.fn(async (_options?: unknown) => { if (answer instanceof Error) throw answer; return answer as never; }) });

describe('STORY-001 R1 how the system picker is called', () => {
  it('STORY-001 R1 the lists are PDF, JPEG, PNG, WebP for a file and JPEG, PNG, WebP for photos; HEIC is in neither', () => {
    expect([...PICKER_FILE_TYPES]).toEqual(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']); expect([...PICKER_PHOTO_TYPES]).toEqual(['image/jpeg', 'image/png', 'image/webp']);
    for (const l of [PICKER_FILE_TYPES, PICKER_PHOTO_TYPES]) for (const t of l) expect(t).not.toMatch(/hei[cf]|\*/);
  });
  it('STORY-001 R2 a file pick passes exactly the four types, one file, and copyToCacheDirectory false; nothing else', async () => {
    const p = port({ canceled: true }); await pickFiles(p, 'file'); expect(p.getDocumentAsync).toHaveBeenCalledTimes(1); expect(p.getDocumentAsync.mock.calls[0]![0]).toEqual({ type: [...PICKER_FILE_TYPES], multiple: false, copyToCacheDirectory: false });
  });
  it('STORY-001 AC3 a photos pick passes the three image types, allows several, and copyToCacheDirectory false', async () => {
    const p = port({ canceled: true }); await pickFiles(p, 'photos'); expect(p.getDocumentAsync.mock.calls[0]![0]).toEqual({ type: [...PICKER_PHOTO_TYPES], multiple: true, copyToCacheDirectory: false });
  });
  it('STORY-001 AC3 three photos are three uris, in the order the picker gave them, and nothing else of the answer is kept: no name, no MIME, no size', async () => {
    const r = await pickFiles(port({ canceled: false, assets: [asset(3), asset(1), asset(2)] }), 'photos');
    expect(r).toEqual({ ok: true, uris: [asset(3).uri, asset(1).uri, asset(2).uri] }); expect(JSON.stringify(r)).not.toMatch(/CANARY|image\/jpeg|"size"/);
  });
  it('STORY-001 AC1 a cancelled picker creates nothing', async () => {
    expect(await pickFiles(port({ canceled: true }), 'file')).toEqual({ ok: false, cancelled: true }); expect(await pickFiles(port({ canceled: true, assets: [asset(1)] }), 'file')).toEqual({ ok: false, cancelled: true }); expect(await pickFiles(port({ canceled: false, assets: [] }), 'file')).toEqual({ ok: false, cancelled: true });
  });
  it.each([new Error('boom CANARY-name'), null, undefined, 'x', { canceled: false }, { canceled: false, assets: 'x' }, { canceled: false, assets: [{ name: 'a' }] }, { canceled: false, assets: [{ uri: 5 }] }, { canceled: false, assets: [{ uri: '' }] }])('STORY-001 R1 an answer of %j is unreadable, never a throw, and its text is not passed on', async (answer) => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {})); const r = await pickFiles(port(answer), 'file');
    expect(r).toEqual({ ok: false, code: 'unreadable' }); expect(JSON.stringify(r)).not.toMatch(/CANARY|boom/); for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-001 R1 a single-file pick that answers several keeps only the first (one file was asked for)', async () => {
    expect(await pickFiles(port({ canceled: false, assets: [asset(1), asset(2)] }), 'file')).toEqual({ ok: true, uris: [asset(1).uri] });
  });
});

describe('STORY-001 R1 the build asks for no storage or media permission', () => {
  const requested = new Set(config.android?.permissions ?? []); const blocked = new Set(config.android?.blockedPermissions ?? []);
  it.each(['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE', 'READ_MEDIA_IMAGES', 'READ_MEDIA_VIDEO', 'READ_MEDIA_AUDIO', 'READ_MEDIA_VISUAL_USER_SELECTED', 'MANAGE_EXTERNAL_STORAGE', 'ACCESS_MEDIA_LOCATION'])('STORY-001 R1.2 android.permission.%s is not requested and is blocked against a library that would merge it', (p) => {
    expect(requested.has(`android.permission.${p}`)).toBe(false); expect(blocked.has(`android.permission.${p}`)).toBe(true);
  });
  it('STORY-001 R1.3 no file of the app calls takePersistableUriPermission: the grant is used once for the copy and dropped', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.name === 'node_modules' || e.name === 'build' ? [] : e.isDirectory() ? walk(join(d, e.name)) : /\.(ts|tsx|kt|java|xml)$/.test(e.name) ? [join(d, e.name)] : []));
    const root = resolve(import.meta.dirname, '..'); for (const f of [...walk(join(root, 'src')), ...walk(join(root, 'modules')), ...walk(join(root, 'plugins'))]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/takePersistableUriPermission/);
  });
});

describe('STORY-001 R7 the upload screens are secure, and the lock holds across the picker', () => {
  it.each([['choose', 'addReport'], ['person', 'whoIsThisFor'], ['pages', 'yourPages'], ['working', 'gettingReady'], ['review', 'checkBeforeSaving'], ['saved', 'saved'], ['refused', 'addReport']] as const)('STORY-001 R7 the phase %s is the screen %s and draws behind FLAG_SECURE', (phase, screen) => {
    expect(uploadScreenFor(phase)).toBe(screen); expect(isSecureScreen(uploadScreenFor(phase))).toBe(true);
  });
  it.each(['', 'camera', 'importMany', undefined, null, 5])('STORY-001 R7 the phase %j is not an upload screen: it throws, so a screen never falls back to "not secure"', (phase) => { expect(() => uploadScreenFor(phase as never)).toThrow(); });
  it('STORY-001 R7.3 back from the picker: locked shows the lock and nothing of the upload; unlocked with files goes on; a cancel goes back', () => {
    const picked = { ok: true as const, uris: ['content://x/1'] };
    expect(afterPicker({ locked: true, picked })).toEqual({ next: 'lock' }); expect(afterPicker({ locked: false, picked })).toEqual({ next: 'continue' });
    expect(afterPicker({ locked: false, picked: { ok: false, cancelled: true } })).toEqual({ next: 'cancelled' }); expect(afterPicker({ locked: true, picked: { ok: false, cancelled: true } })).toEqual({ next: 'lock' });
    expect(afterPicker({ locked: false, picked: { ok: false, code: 'unreadable' } })).toEqual({ next: 'continue' });
  });
});
