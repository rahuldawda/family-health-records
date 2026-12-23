// STORY-051: the Android app uses the two protections against a server that never answers (packages/core: STORY-051.cold-start-no-answer). services.ts and AppRoot.tsx need
// native modules, so their source is read, as STORY-080.http-cache does.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

describe('STORY-051 the app start is wired to never wait for ever', () => {
  it('STORY-051 the family API gets a limit for the reads the start waits for', () => {
    expect(source('services.ts')).toMatch(/createFamilyApi\(\{[^}]*startupTimeoutMs: 10_000,/s);
  });
  it('STORY-051 the disclaimer step before Home asks `due`, which trusts this phone\'s confirmation without a request', () => {
    const app = source('AppRoot.tsx');
    expect(app).toContain('await disclaimerAck.due(me)');
  });
});

describe('STORY-051 the start and the gate use the offline start rule', () => {
  it('STORY-051 boot decides with `decideStart` and wipes when no session is stored; the gate reads say whether they were answered', () => {
    const app = source('AppRoot.tsx');
    expect(app).toContain("if (start.mode === 'signed_out' && start.wipe) await endOffline('unauthorized');");
    expect(app).toContain('rt.session.start(account, rt.session.generation())');
    expect(app).toContain('await askGate(async () => familyApi.gateDeletionStatus(await accessToken()), refreshOnce)');
    expect(app).toContain('await askGate(async () => familyApi.gateAboutYou(await accessToken()), refreshOnce)');
    expect(app).not.toContain('familyApi.gateDeletionStatus(token)');
    expect(app).toContain('forceRefresh(() => supabase.auth.refreshSession())');
    expect(app).toContain('refreshSession: refreshOnce,');
    expect(app).not.toContain('familyApi.deletionStatus(');
  });
  it('STORY-051 the auth client has a request limit and the library\'s own storage key; the expire link exists only in the E2E build', () => {
    expect(source('supabase.ts')).toMatch(/global: \{ fetch: withRequestLimit\(keepSessionUnlessRefused\(.*\), 10_000\) \}/);
    expect(source('AppRoot.tsx')).toContain("process.env.EXPO_PUBLIC_E2E_STANDIN === '1' && url === 'fhr-e2e://expire-session'");
  });
});

describe('STORY-051 saved-copy mode draws and sends nothing of the account', () => {
  const app = source('AppRoot.tsx');
  it('STORY-051 when the mode ends by a refusal or a sign-out, the gate screen is set in the same step, before anything is wiped or drawn', () => {
    expect(app).toContain("if (savedCopyOnly) setScreen('gate');");
    expect(app.indexOf("if (savedCopyOnly) setScreen('gate');")).toBeLessThan(app.indexOf('setOfflineOnly(null); await offlineLocal.clear();'));
  });
  it('STORY-051 the saved-copy Home has Sign out', () => {
    expect(app).toContain("<HomeScreen onOpenEmergency={() => setScreen('emergencyWho')} onSignOut={() => void signOut()} footer={<Banner testID=\"offline-banner\">");
  });
  it('STORY-051 coming to the front or back online, nothing is read or sent for the account in this mode', () => {
    expect(app).toContain("s === 'active' && signedInRef.current && !savedCopyRef.current) void foregroundSync.onActive()");
    expect(app).toContain("s === 'active' && signedInRef.current && !savedCopyRef.current) void syncGroup()");
    expect(app).toContain('if (!signedIn || !online || offlineOnly) return;');
    expect(app).toContain('if (!savedCopyRef.current) void ui.retry();');
  });
  it('STORY-051 every check of the phone\'s connection has a time limit', () => {
    expect(app).not.toContain('await phoneOnline()');
  });
});
