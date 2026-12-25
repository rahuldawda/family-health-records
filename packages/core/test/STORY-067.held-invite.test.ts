// STORY-067: what happens to an invite link that is waiting. Every step before Home is finished first; the age and consent steps are never stepped over.
import { describe, expect, it } from 'vitest';
import { heldInviteStep, type HeldInviteAt } from '../src/index.ts';

const out: HeldInviteAt = { signedIn: false, screen: 'signin', signingIn: false, joining: false, savedCopy: false, addingReport: false, accountDeleted: false, sameInvite: false };
const home: HeldInviteAt = { ...out, signedIn: true, screen: 'home' };

describe('STORY-067 a held invite link', () => {
  it('STORY-067 a person who is not signed in sees the invite, except while something is under way or being said', () => {
    for (const screen of ['signin', 'inviteOnly', 'useInvite', 'invite', 'problem', 'joining']) expect(heldInviteStep({ ...out, screen }), screen).toBe('invite');
    for (const at of [{ screen: 'boot' }, { screen: 'gate' }, { screen: 'aboutYou' }, { screen: 'removed' }, { signingIn: true }, { joining: true }, { accountDeleted: true }]) expect(heldInviteStep({ ...out, ...at }), JSON.stringify(at)).toBe('wait');
  });
  it('STORY-067 on the consent screens another link waits, and the same link again is not a second one', () => {
    expect(heldInviteStep({ ...out, screen: 'consent' })).toBe('wait');
    expect(heldInviteStep({ ...out, screen: 'consent', joining: true })).toBe('wait');
    expect(heldInviteStep({ ...out, screen: 'consent', sameInvite: true })).toBe('drop');
  });
  it('STORY-067 a signed-in person is told they are a member only past every step before Home', () => {
    for (const at of [{ screen: 'boot' }, { screen: 'gate' }, { screen: 'aboutYou' }, { screen: 'emergencyWho' }, { screen: 'consent' }, { screen: 'signin' }, { screen: 'removed' }, { savedCopy: true }, { addingReport: true }]) expect(heldInviteStep({ ...home, ...at }), JSON.stringify(at)).toBe('wait');
    for (const screen of ['home', 'settings', 'reports', 'trends', 'problem']) expect(heldInviteStep({ ...home, screen }), screen).toBe('member');
  });
});
