// What the app knows about the invite link it was opened with (STORY-067). Every link that is opened, and every retry, gets a new `seq`,
// and a preview answer is accepted only for the `seq` it was asked for. So a preview is never reused for a later link, even when the token is
// the same (a used invite must show "can't be used" the second time), and signing out or leaving clears everything.
export interface PreviewData { familyName: string; inviterFirstName: string; memberCount: number }
export type PreviewValue = { kind: 'ok'; preview: PreviewData } | { kind: 'failed' } | { kind: 'unusable' };
export interface InviteState { seq: number; token: string | null; value: PreviewValue | null }
export type InviteView = 'none' | 'loading' | 'ok' | 'failed' | 'problem';

export const noInvite: InviteState = { seq: 0, token: null, value: null };
export const openInvite = (s: InviteState, token: string): InviteState => ({ seq: s.seq + 1, token, value: null });
export const retryInvite = (s: InviteState): InviteState => ({ seq: s.seq + 1, token: s.token, value: null });
export const clearInvite = (s: InviteState): InviteState => ({ seq: s.seq + 1, token: null, value: null });
/** An answer for an older `seq` is ignored. */
export const withPreview = (s: InviteState, seq: number, value: PreviewValue): InviteState => (seq === s.seq ? { ...s, value } : s);
export const inviteView = (s: InviteState): InviteView =>
  !s.token ? 'none' : s.value === null ? 'loading' : s.value.kind === 'ok' ? 'ok' : s.value.kind === 'failed' ? 'failed' : 'problem';
