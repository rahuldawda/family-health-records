// STORY-080 (sign-out wipes what the phone keeps) for the PDF engines' temporary copies of reports, security condition on #74 (THREAT_MODEL P-M5: "deleted at job end, on sign-out and by a sweep at app start").
// The native sweep runs on a device; here: the JS call reaches it, the app calls it on every sign-out path, and the native code deletes only `engine-*` files that no running call owns.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({ sweepTemps: vi.fn<() => Promise<void>>() }));

import { sweepEngineTemps } from '../src/engine-temps.ts';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('STORY-080 sign-out removes the engine temporary files', () => {
  beforeEach(() => { native.sweepTemps.mockReset(); native.sweepTemps.mockResolvedValue(undefined) });
  it('STORY-080 the sign-out sweep reaches the native sweepTemps, and a missing module is a no-op, never an error', async () => {
    sweepEngineTemps(() => ({ sweepEngineTemps: native.sweepTemps }));
    expect(native.sweepTemps).toHaveBeenCalledTimes(1);
    native.sweepTemps.mockRejectedValue(new Error('no module'));
    expect(() => sweepEngineTemps(() => { throw new Error('module not found'); })).not.toThrow();
  });
  it('STORY-080 the app sweeps on the auth SIGNED_OUT event, which every way out ends in (button, removed member, account deletion, sign in again), and in signOut() itself', () => {
    const app = read('../src/AppRoot.tsx');
    expect(app).toMatch(/event === 'SIGNED_OUT'\) \{ sweepEngineTemps\(\);/);
    // S5-B3 wipes the saved emergency cards first (endOffline), then the session ends and the engine temp files go straight after it
    expect(app).toMatch(/async function signOut\(\) \{\s*(?:await endOffline\('sign_out'\);\s*)?await supabase\.auth\.signOut\(\{ scope: 'local' \}\);\s*sweepEngineTemps\(\);/);
  });
  it('STORY-080 the native sweep deletes only files named engine-* in the temporary folder that no running call owns, and runs at module start too', () => {
    const kt = read('../modules/fhr-pdf/android/src/main/java/dev/fhr/pdf/FhrPdfModule.kt');
    const sweep = /private fun sweepLeftovers\(\) \{[\s\S]*?\n {2}\}/.exec(kt)?.[0] ?? '';
    expect(sweep).toContain('java.io.tmpdir'); expect(sweep).toContain('startsWith("engine-")'); expect(sweep).toContain('!live.contains(f.path)'); expect(sweep).toContain('f.delete()');
    expect(sweep).not.toMatch(/deleteRecursively/);
    expect(kt).toMatch(/AsyncFunction\("sweepTemps"\) \{\s*sweepLeftovers\(\)/); expect(kt).toMatch(/OnCreate \{ sweepLeftovers\(\) \}/);
  });
});
