// STORY-001 AC1 and security S5-A7 R1, R2, R3, R4, R6 (Android): the picked file becomes ONE capped, app-private copy made by our own native method, judged by its bytes, deleted at the end of the job, and swept at start and on sign-out.
// Module under test: apps/mobile/src/upload/intake.ts. The copying itself is native (a stream copy into files/inbox, so no 64 MiB file passes through Hermes); this module is the JavaScript half, tested here with a fake native side.
//   createIntake({ native, packageName, maxInputBytes }) -> { copy(uri, cap), endJob(), sweep(), pending() }
//     native: { copyIntake(uri, maxBytes) -> { ok: true, path, size, kind: 'pdf' | 'jpeg' | 'png' | 'webp' } | { ok: false, code: 'too_large' | 'unreadable' | 'unsupported_type' | 'heic' },   the native side: content:// only, a random UUID name
//              with no extension in files/inbox, the cap counted WHILE copying (a partial file is deleted), the type judged from the first bytes, never from the picker's MIME or the display name
//              readInbox(path) -> Uint8Array,   removeInbox(path),   sweepInbox() (every file of files/inbox) }
//     copy(uri, cap): `uri` must be a string with the scheme content:// and an authority that is not our own package's (packageName, or an authority that starts with `${packageName}.`, in any letter case): anything else is
//       { ok: false, code: 'unreadable' } WITHOUT asking native (a confused deputy could otherwise make the app upload its own files). The picker's MIME and the file's name are not parameters: there is no way to pass them.
//       native is asked once, with maxBytes = the cap, or maxInputBytes when no cap is known (never more than maxInputBytes). Its refusal codes pass through; a throw, or an answer that is not one of the shapes above, is 'unreadable'.
//       The answer on success: { ok: true, file: { type, size, read() }, discard() }: type from kind (pdf application/pdf, jpeg image/jpeg, png image/png, webp image/webp), size the size of the COPY, read() reads the inbox copy
//       (readInbox) and never the uri, discard() removes that one copy. The answer holds no uri, no path and no name.
//     endJob(): removes every copy this job made (removeInbox), one by one: one that fails does not stop the others, stays counted in pending() and is tried again by the next endJob; twice is fine.
//     sweep(): sweepInbox(), for app start and sign-out; it never throws.
//   withIntake(intake, run): runs `run` and calls endJob in a finally: after success, a throw and a rejection (cancel).
//   Nothing is ever logged or printed, and no error text of native or of the uri is passed on.
// Contract: docs/testing/s5/S5-A7.md. Synthetic data only.
import { describe, expect, it, vi } from 'vitest';
import { createIntake, withIntake } from '../src/upload/intake.ts';

const PKG = 'dev.fhr.app';
const MAX = 64 * 1024 * 1024;
const OK_URI = 'content://com.android.providers.downloads.documents/document/CANARY-folder%2FCANARY-name.pdf';
function fake(o: { answer?: unknown; throws?: boolean; failRemove?: (p: string) => boolean } = {}) {
  let n = 0; const made: string[] = []; const removed: string[] = [];
  const native = {
    copyIntake: vi.fn(async (uri: string, max: number) => {
      void uri; void max; if (o.throws) throw new Error(`provider said no for ${uri}`);
      if (o.answer !== undefined) return o.answer as never;
      const path = `/data/user/0/dev.fhr.app/files/inbox/00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`; made.push(path); return { ok: true as const, path, size: 1234, kind: 'pdf' as const };
    }),
    readInbox: vi.fn(async (p: string) => { void p; return new TextEncoder().encode('%PDF-1.7 body'); }),
    removeInbox: vi.fn(async (p: string) => { if (o.failRemove?.(p)) throw new Error(`locked ${p}`); removed.push(p); }),
    sweepInbox: vi.fn(async () => {}),
  };
  return { native, made, removed, intake: createIntake({ native, packageName: PKG, maxInputBytes: MAX }) };
}

describe('STORY-001 AC1 and R2 only a content:// URI of another app is copied', () => {
  it.each(['file:///data/data/dev.fhr.app/files/secret.db', 'file:///sdcard/Download/a.pdf', 'http://example.test/a.pdf', 'https://example.test/a.pdf', 'data:application/pdf;base64,AAAA', 'javascript:alert(1)', 'content:', 'content//x', '/storage/emulated/0/a.pdf', '', '   ', 'CONTENT-X://a'])('STORY-001 R2 %j is refused as unreadable, and native is never asked', async (uri) => {
    const f = fake(); expect(await f.intake.copy(uri, 1000)).toEqual({ ok: false, code: 'unreadable' }); expect(f.native.copyIntake).not.toHaveBeenCalled();
  });
  it.each([null, undefined, 5, {}, ['content://a/b']])('STORY-001 R2 a uri of %j is unreadable without a throw', async (uri) => { const f = fake(); expect(await f.intake.copy(uri as never, 1000)).toEqual({ ok: false, code: 'unreadable' }); expect(f.native.copyIntake).not.toHaveBeenCalled(); });
  it.each(['content://dev.fhr.app/files/inbox/x', 'content://dev.fhr.app.fileprovider/root/x', 'content://DEV.FHR.APP.fileprovider/x', 'content://dev.fhr.app.documents/doc/1', 'content://dev.fhr.app:8080/x', 'content://user@dev.fhr.app/x'])('STORY-001 R2 our own authority %s is refused, whatever the letter case (a confused deputy)', async (uri) => {
    const f = fake(); expect(await f.intake.copy(uri, 1000)).toEqual({ ok: false, code: 'unreadable' }); expect(f.native.copyIntake).not.toHaveBeenCalled();
  });
  it('STORY-001 R2 an authority that only looks like ours is another app\'s and is copied: dev.fhr.application, other.dev.fhr.app', async () => {
    for (const uri of ['content://dev.fhr.application/x', 'content://other.dev.fhr.app/x', 'content://com.android.externalstorage.documents/document/primary%3AA']) { const f = fake(); expect((await f.intake.copy(uri, 1000)).ok, uri).toBe(true); }
  });
});

describe('STORY-001 R2 the cap, the bytes and the answer', () => {
  it('STORY-001 R2 native is asked once, with the cap as the byte limit; with no cap, with the engines\' input limit; a cap above that limit is cut to it', async () => {
    for (const [cap, want] of [[5000, 5000], [null, MAX], [MAX * 2, MAX], [1, 1]] as const) { const f = fake(); await f.intake.copy(OK_URI, cap); expect(f.native.copyIntake).toHaveBeenCalledTimes(1); expect(f.native.copyIntake.mock.calls[0]![1], String(cap)).toBe(want); }
  });
  it.each([['pdf', 'application/pdf'], ['jpeg', 'image/jpeg'], ['png', 'image/png'], ['webp', 'image/webp']])('STORY-001 R2 a copy judged %s by its bytes is of type %s', async (kind, type) => {
    const f = fake({ answer: { ok: true, path: '/data/user/0/dev.fhr.app/files/inbox/00000000-0000-4000-8000-000000000001', size: 99, kind } }); const r = await f.intake.copy(OK_URI, 1000); expect(r.ok && r.file.type).toBe(type);
  });
  it('STORY-001 R2 the file has the size of the COPY, reads the inbox copy through readInbox, and the answer holds no uri, no path and no name', async () => {
    const f = fake(); const r = await f.intake.copy(OK_URI, 1000); if (!r.ok) throw new Error('copy'); expect(r.file.size).toBe(1234); expect(new TextDecoder().decode(await r.file.read())).toContain('%PDF-'); expect(f.native.readInbox).toHaveBeenCalledWith(f.made[0]);
    expect(JSON.stringify({ type: r.file.type, size: r.file.size })).not.toMatch(/content|CANARY|inbox/); expect(Object.keys(r).sort()).toEqual(['discard', 'file', 'ok']); expect(Object.keys(r.file).sort()).toEqual(['read', 'size', 'type']);
  });
  it.each(['too_large', 'unreadable', 'unsupported_type', 'heic'])('STORY-001 R2 R6 native\'s %s passes through as it is, and nothing is left to remove', async (code) => {
    const f = fake({ answer: { ok: false, code } }); expect(await f.intake.copy(OK_URI, 1000)).toEqual({ ok: false, code }); await f.intake.endJob(); expect(f.native.removeInbox).not.toHaveBeenCalled();
  });
  it.each([undefined, null, 'x', { ok: true }, { ok: true, path: 5, size: 1, kind: 'pdf' }, { ok: true, path: '/p', size: -1, kind: 'pdf' }, { ok: true, path: '/p', size: 1, kind: 'gif' }, { ok: false, code: 'CANARY text' }, { ok: false }])('STORY-001 R2 an answer of %j is unreadable', async (answer) => {
    const f = fake({ answer: answer === undefined ? { nope: 1 } : answer }); expect(await f.intake.copy(OK_URI, 1000)).toEqual({ ok: false, code: 'unreadable' });
  });
  it('STORY-001 R2 R4 a native side that throws is unreadable, and the text of its error and the uri are nowhere', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {})); const f = fake({ throws: true }); const r = await f.intake.copy(OK_URI, 1000);
    expect(r).toEqual({ ok: false, code: 'unreadable' }); expect(JSON.stringify(r)).not.toMatch(/CANARY|provider|content/); for (const s of spies) { expect(s).not.toHaveBeenCalled(); s.mockRestore(); }
  });
  it('STORY-001 R2 there is no way to pass the picker\'s MIME or a file name: copy takes the uri and the cap and nothing else', () => { expect(createIntake({ native: fake().native, packageName: PKG, maxInputBytes: MAX }).copy.length).toBeLessThanOrEqual(2); });
});

describe('STORY-001 R3 every copy is gone at the end of the job, and swept at start and sign-out', () => {
  it('STORY-001 R3 endJob removes every copy of the job, once each, and pending is 0', async () => {
    const f = fake(); for (let i = 0; i < 3; i++) await f.intake.copy(OK_URI, 1000); expect(f.made).toHaveLength(3); await f.intake.endJob(); expect([...f.removed].sort()).toEqual([...f.made].sort()); expect(f.intake.pending()).toBe(0); await f.intake.endJob(); expect(f.removed).toHaveLength(3);
  });
  it('STORY-001 R3 a copy that cannot be removed does not stop the others: it stays counted, and the next endJob takes it', async () => {
    let locked = true; const f = fake({ failRemove: (p) => locked && p.endsWith('2') }); for (let i = 0; i < 3; i++) await f.intake.copy(OK_URI, 1000);
    await expect(f.intake.endJob()).resolves.toBeUndefined(); expect(f.removed).toHaveLength(2); expect(f.intake.pending()).toBe(1); locked = false; await f.intake.endJob(); expect(f.removed).toHaveLength(3); expect(f.intake.pending()).toBe(0);
  });
  it('STORY-001 R3 discard removes that one copy and no other, and endJob does not try it again', async () => {
    const f = fake(); const a = await f.intake.copy(OK_URI, 1000); await f.intake.copy(OK_URI, 1000); if (!a.ok) throw new Error('copy'); await a.discard(); expect(f.removed).toEqual([f.made[0]]); await f.intake.endJob(); expect(f.removed).toEqual([f.made[0], f.made[1]]);
  });
  it('STORY-001 R3 the sweep asks native to remove every file of the inbox, and never throws', async () => {
    const f = fake(); await f.intake.sweep(); expect(f.native.sweepInbox).toHaveBeenCalledTimes(1); f.native.sweepInbox.mockRejectedValueOnce(new Error('x')); await expect(f.intake.sweep()).resolves.toBeUndefined();
  });
  it('STORY-001 R3 withIntake ends the job after success, after a throw and after a cancelled (rejected) run, and gives back the answer or the very error', async () => {
    for (const run of [async () => 'done', async () => { throw new Error('boom'); }, () => Promise.reject(new DOMException('cancelled', 'AbortError'))]) {
      const f = fake(); await withIntake(f.intake, async () => { await f.intake.copy(OK_URI, 1000); return run(); }).catch(() => {}); expect(f.removed).toHaveLength(1);
    }
    const f = fake(); expect(await withIntake(f.intake, async () => 42)).toBe(42); const err = new Error('x'); await expect(withIntake(f.intake, async () => { throw err; })).rejects.toBe(err);
  });
});
