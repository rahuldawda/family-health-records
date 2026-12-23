// The web app's side of joining with an invite (STORY-067): how joinWithInvite reaches the server and how a session that did not end in a membership is removed.
import type { Backend, JoinPorts, SessionManager } from '@fhr/core';

export function webJoinPorts(d: { backend: Pick<Backend, 'prepareInvite' | 'redeemInvite' | 'isMember'>; manager: Pick<SessionManager, 'getAccessToken' | 'signOut'>; forgetNames(): void }): Omit<JoinPorts, 'google' | 'auth'> & Required<Pick<JoinPorts, 'isMember'>> {
  const token = async () => (await d.manager.getAccessToken()) ?? '';
  return {
    prepareInvite: (i) => d.backend.prepareInvite(i),
    redeemInvite: async (i) => d.backend.redeemInvite(await token(), i),
    isMember: async () => d.backend.isMember(await token()),
    discardSession: () => { d.forgetNames(); return d.manager.signOut(); },
  };
}
