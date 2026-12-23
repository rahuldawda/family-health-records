// The Android app's side of joining with an invite (STORY-067): how joinWithInvite reaches the server and how a session that did not end in a membership is removed.
import type { Backend, JoinPorts } from '@fhr/core';

export function mobileJoinPorts(d: { backend: Pick<Backend, 'prepareInvite' | 'redeemInvite' | 'isMember'>; accessToken(): Promise<string>; signOutHere(): Promise<unknown> }): Omit<JoinPorts, 'google' | 'auth'> & Required<Pick<JoinPorts, 'isMember'>> {
  return {
    prepareInvite: (i) => d.backend.prepareInvite(i),
    redeemInvite: async (i) => d.backend.redeemInvite(await d.accessToken(), i),
    isMember: async () => d.backend.isMember(await d.accessToken()),
    discardSession: async () => { await d.signOutHere(); },
  };
}
