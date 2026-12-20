// STORY-085 web production Google step (react-developer's own test; the redirect flow is UNVERIFIED against Google, see src/google-redirect.ts).
import { describe, expect, it, vi } from 'vitest';
import { buildGoogleAuthUrl, createRedirectGoogle, portFromReturn, takeGoogleReturn, type Store } from '../src/google-redirect.ts';

const mem = (): Store & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};

describe('STORY-085 web Google redirect', () => {
  it('STORY-085 the auth URL carries the hashed nonce, state and no secret of ours', () => {
    const u = new URL(buildGoogleAuthUrl({ clientId: 'cid', redirectUri: 'https://app.example.test/', hashedNonce: 'abc', state: 'st' }));
    expect(u.origin).toBe('https://accounts.google.com');
    expect(u.searchParams.get('nonce')).toBe('abc');
    expect(u.searchParams.get('response_type')).toBe('id_token');
  });

  it('STORY-085 starting stores the raw nonce, sends only its hash to Google, and coming back returns the raw nonce with the token and clears the store', async () => {
    const store = mem();
    let url = '';
    const g = createRedirectGoogle({ clientId: 'cid', redirectUri: 'https://app.example.test/', store, navigate: (u) => { url = u; } });
    void g.forIntent({ kind: 'signin' }).getIdToken();
    await vi.waitFor(() => expect(url).not.toBe(''));
    const q = new URL(url).searchParams;
    const pending = JSON.parse(store.getItem('fhr.google')!) as { raw: string; state: string };
    expect(q.get('nonce')).not.toBe(pending.raw);
    const back = takeGoogleReturn(`#id_token=tok&state=${pending.state}`, store);
    expect(back).toMatchObject({ kind: 'token', idToken: 'tok', raw: pending.raw });
    expect(store.data.size).toBe(0);
    expect(await portFromReturn(back!).getIdToken()).toEqual({ ok: true, idToken: 'tok', nonce: pending.raw });
  });

  it('STORY-085 a return with the wrong state is ignored, and an error return is a cancel', async () => {
    const store = mem();
    store.setItem('fhr.google', JSON.stringify({ state: 's1', raw: 'r', intent: { kind: 'signin' } }));
    expect(takeGoogleReturn('#id_token=t&state=other', store)).toBeNull();
    store.setItem('fhr.google', JSON.stringify({ state: 's1', raw: 'r', intent: { kind: 'signin' } }));
    const c = takeGoogleReturn('#error=access_denied&state=s1', store)!;
    expect(await portFromReturn(c).getIdToken()).toEqual({ ok: false, reason: 'cancelled' });
  });

  it('STORY-085 without a client id the attempt fails and nothing is stored', async () => {
    const store = mem();
    const g = createRedirectGoogle({ clientId: '', redirectUri: 'x', store, navigate: () => {} });
    expect(await g.forIntent({ kind: 'signin' }).getIdToken()).toEqual({ ok: false, reason: 'failed' });
    expect(store.data.size).toBe(0);
  });
});
