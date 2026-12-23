// STORY-100: when the server ends the session, wherever the person is, the sign-in screen says so. Not after a sign-out the app makes itself (the person's own, a removal, account deletion, under 18), which has its own screen or words.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { markOwnSignOuts } from '../src/auth-route.ts';

/** As the auth library does it: the event is sent, and waited for, before `signOut` resolves; a refused session is ended without a call of `signOut`. */
function world() {
  const heard: boolean[] = [];
  let fail = false;
  const event = () => { heard.push(ends.endedByServer()); };
  const auth = { signOut: async (_o: { scope: 'local' }) => { await Promise.resolve(); if (fail) throw new Error('no'); event(); return { error: null }; } };
  const ends = markOwnSignOuts(auth);
  return { auth, heard, serverEnds: event, failNext: () => { fail = true; } };
}

describe('STORY-100 who ended the session', () => {
  it('STORY-100 a sign-out the app makes itself is not the server\'s', async () => {
    const w = world();
    await expect(w.auth.signOut({ scope: 'local' })).resolves.toEqual({ error: null });
    expect(w.heard).toEqual([false]);
  });
  it('STORY-100 an end the app did not ask for is the server\'s, also after an own sign-out that failed', async () => {
    const w = world();
    w.failNext();
    await expect(w.auth.signOut({ scope: 'local' })).rejects.toThrow();
    w.serverEnds();
    expect(w.heard).toEqual([true]);
  });
});

// AppRoot cannot run without a phone, so its wiring is read
describe('STORY-100 the app says it wherever the server ends the session', () => {
  const app = readFileSync(resolve(import.meta.dirname, '../src/AppRoot.tsx'), 'utf8');
  it('STORY-100 the sign-outs of the app are marked once, on the client, before the app can make one', () => {
    expect(app).toMatch(/^const ends = markOwnSignOuts\(supabase\.auth\);$/m);
  });
  it('STORY-100 the sign-out event sets the words when the server ended it', () => {
    expect(app).toMatch(/event === 'SIGNED_OUT'\) \{[^\n]*if \(ends\.endedByServer\(\)\) setStatus\('signed_out'\);/);
  });
  it('STORY-100 the two ends the app makes on the server\'s word say it too', () => {
    expect(app).toMatch(/verdict === 'negative'\) \{[^\n]*await supabase\.auth\.signOut\(\{ scope: 'local' \}\); setStatus\('signed_out'\)/);
    expect(app).toMatch(/r\.code === 'gone'\) \{[^\n]*await supabase\.auth\.signOut\(\{ scope: 'local' \}\); setStatus\('signed_out'\)/);
  });
});
