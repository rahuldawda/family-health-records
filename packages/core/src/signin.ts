// Sign in with Google (STORY-085, STORY-086 AC1). Pure logic over two injected adapters. The result never holds the ID token or
// the nonce. "invite_only" is recognised by the marker the Before User Created hook puts in its rejection message.
export type GoogleResult =
  | { ok: true; idToken: string; nonce: string }
  | { ok: false; reason: 'cancelled' | 'no_network' | 'no_account' | 'failed' };

export interface GooglePort { getIdToken(): Promise<GoogleResult> }
export type AuthResult = { ok: true } | { ok: false; error: { message: string; status?: number } };
export interface AuthPort {
  signInWithIdToken(i: { provider: 'google'; token: string; nonce: string }): Promise<AuthResult>;
}
export type SignInStatus = 'signed_in' | 'cancelled' | 'offline' | 'invite_only' | 'failed';

export async function signInWithGoogle(p: { google: GooglePort; auth: AuthPort }): Promise<{ status: SignInStatus }> {
  let g: GoogleResult;
  try { g = await p.google.getIdToken(); } catch { return { status: 'failed' }; }
  if (!g.ok) {
    if (g.reason === 'cancelled') return { status: 'cancelled' };
    if (g.reason === 'no_network') return { status: 'offline' };
    return { status: 'failed' };
  }
  let r: AuthResult;
  try { r = await p.auth.signInWithIdToken({ provider: 'google', token: g.idToken, nonce: g.nonce }); }
  catch { return { status: 'offline' }; }
  if (r.ok) return { status: 'signed_in' };
  return { status: r.error.message.includes('invite_only') ? 'invite_only' : 'failed' };
}
