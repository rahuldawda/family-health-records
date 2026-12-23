// Joining a family with an invite (STORY-067 AC1, AC9, AC11). Order: consent screens are already done; then Google, then
// prepare-invite (the server checks the ID token and the invite and writes a 10-minute claim), then Supabase sign-in (the
// Before User Created hook admits only a claimed identity), then redeem-invite (account, profile, membership and the two consent
// records in one transaction). Pure: every network call is injected. Neither the invite token nor an ID token is returned or logged.
import type { ConsentResult } from './consent-flow.ts';
import type { AuthPort, GooglePort } from './signin.ts';

export type BackendResult = { ok: true } | { ok: false; status: number; code: string };
/** The code of a redeem-invite answer that does not say what the server did. */
export const NO_ANSWER = 'no_answer';
export type JoinStatus = 'joined' | 'cancelled' | 'offline' | 'failed' | 'unknown' | 'used' | 'expired' | 'member' | 'outdated';

export interface JoinPorts {
  google: GooglePort;
  /** Signs in with Supabase Auth and stores the session. */
  auth: AuthPort;
  prepareInvite(i: { token: string; googleIdToken: string; nonce: string }): Promise<BackendResult>;
  redeemInvite(i: { token: string; consent: ConsentResult; method: 'button' }): Promise<BackendResult>;
  /** Asked once, only when redeem-invite gave no clear answer: is this account a member now? True only for a clear yes. */
  isMember?(): Promise<boolean>;
  /** Removes a session that did not end in a membership (signs out, best effort). */
  discardSession(): Promise<void>;
}

const BY_CODE: Record<string, JoinStatus> = {
  invite_unusable: 'unknown',
  invite_used: 'used',
  invite_expired: 'expired',
  claim_expired: 'expired',
  already_member: 'member',
  consent_outdated: 'outdated', // STORY-110 2b: the text this build shows was replaced; the invite was not used
};

export async function joinWithInvite(p: { token: string; consent: ConsentResult } & JoinPorts): Promise<{ status: JoinStatus }> {
  let g;
  try { g = await p.google.getIdToken(); } catch { return { status: 'failed' }; }
  if (!g.ok) return { status: g.reason === 'cancelled' ? 'cancelled' : g.reason === 'no_network' ? 'offline' : 'failed' };

  let prep: BackendResult;
  try { prep = await p.prepareInvite({ token: p.token, googleIdToken: g.idToken, nonce: g.nonce }); } catch { return { status: 'offline' }; }
  if (!prep.ok) return { status: BY_CODE[prep.code] === 'member' ? 'failed' : (BY_CODE[prep.code] ?? 'failed') };

  let signed;
  try { signed = await p.auth.signInWithIdToken({ provider: 'google', token: g.idToken, nonce: g.nonce }); } catch { return { status: 'offline' }; }
  if (!signed.ok) return { status: 'failed' };

  let red: BackendResult | null = null; // null: the request failed or ran out of time
  try { red = await p.redeemInvite({ token: p.token, consent: p.consent, method: 'button' }); } catch { /* no answer */ }
  if (red?.ok) return { status: 'joined' };
  // The server may have joined this person and the answer got lost: ask once. redeem-invite is never sent again (STORY-067 AC5: a used invite fails).
  if ((!red || red.code === NO_ANSWER) && (await p.isMember?.().catch(() => false)) === true) return { status: 'joined' };
  const status = red ? (BY_CODE[red.code] ?? 'failed') : 'offline';
  // An existing member keeps their session (they can go straight to Home); every other failure leaves no half-joined session.
  if (status !== 'member') await p.discardSession().catch(() => {});
  return { status };
}
