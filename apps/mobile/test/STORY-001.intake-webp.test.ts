// STORY-001 AC3 (S5-A7, team lead decision): a WebP is turned into a PNG at the intake, losslessly, by the native converter (webpToPng in FhrIntake); the job then holds one PNG copy, and a failed conversion leaves nothing. Fakes.
import { describe, expect, it, vi } from 'vitest';
import { createIntake } from '../src/upload/intake.ts';

const URI = 'content://com.android.providers.media.documents/document/image%3A1';
function fake(webp: unknown) {
  const removed: string[] = [];
  const native = {
    copyIntake: vi.fn(async () => ({ ok: true as const, path: '/data/user/0/dev.fhr.app/files/inbox/aaaa', size: 100, kind: 'webp' as const })),
    readInbox: vi.fn(async () => new Uint8Array()), removeInbox: vi.fn(async (p: string) => { removed.push(p); }), sweepInbox: vi.fn(async () => {}),
    webpToPng: vi.fn(async () => webp as never),
  };
  return { native, removed, intake: createIntake({ native, packageName: 'dev.fhr.app', maxInputBytes: 1000 }) };
}
describe('STORY-001 AC3 a WebP becomes a PNG at the intake', () => {
  it('STORY-001 AC3 a WebP is converted with the cap, answered as a PNG of the new size, and the job holds the PNG copy only', async () => {
    const f = fake({ ok: true, path: '/data/user/0/dev.fhr.app/files/inbox/bbbb', size: 250 }); const r = await f.intake.copy(URI, 500);
    expect(f.native.webpToPng).toHaveBeenCalledWith('/data/user/0/dev.fhr.app/files/inbox/aaaa', 500); expect(r.ok && r.file).toMatchObject({ type: 'image/png', size: 250 }); expect(f.intake.pending()).toBe(1);
    await f.intake.endJob(); expect(f.removed).toEqual(['/data/user/0/dev.fhr.app/files/inbox/bbbb']);
  });
  it.each([[{ ok: false, code: 'too_large' }, 'too_large'], [{ ok: false, code: 'unreadable' }, 'unreadable'], [{ nope: 1 }, 'unreadable']])('STORY-001 AC3 a failed conversion %j is %s and leaves nothing held', async (answer, code) => {
    const f = fake(answer); expect(await f.intake.copy(URI, 500)).toEqual({ ok: false, code }); expect(f.intake.pending()).toBe(0); expect(f.removed).toEqual(['/data/user/0/dev.fhr.app/files/inbox/aaaa']);
  });
});
