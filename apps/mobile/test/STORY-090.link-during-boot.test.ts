// STORY-090 / STORY-067 (S5-B5): a link that arrives while the app is booting is never lost, and the disclaimer step never drops it.
import { describe, expect, it, vi } from 'vitest';
import { createLinkInbox } from '../src/link-inbox.ts';
import { stepApplies } from '../src/disclaimer/step-applies.ts';

describe('STORY-090 a link that arrives before boot is done', () => {
  it('STORY-090 it is kept, and acted on exactly once when boot is done', () => {
    const act = vi.fn(); const inbox = createLinkInbox(act);
    inbox.receive('https://x.test/join#t=a', 'event');
    expect(act).not.toHaveBeenCalled();
    inbox.bootDone(); inbox.bootDone();
    expect(act).toHaveBeenCalledTimes(1);
    expect(act).toHaveBeenCalledWith('https://x.test/join#t=a', 'event');
  });
  it('STORY-090 the newest early link wins over the launch link; with no early link the launch link is used', () => {
    const a = vi.fn(); const i1 = createLinkInbox(a);
    i1.receiveInitial('launch'); i1.receive('newer', 'event'); i1.bootDone();
    expect(a.mock.calls).toEqual([['newer', 'event']]);
    const b = vi.fn(); const i2 = createLinkInbox(b);
    i2.receive('newer', 'event'); i2.receiveInitial('launch'); i2.bootDone();
    expect(b.mock.calls).toEqual([['newer', 'event']]);
    const c = vi.fn(); const i3 = createLinkInbox(c);
    i3.receiveInitial('launch'); i3.bootDone();
    expect(c.mock.calls).toEqual([['launch', 'initial']]);
  });
  it('STORY-090 after boot a link is acted on at once', () => {
    const act = vi.fn(); const inbox = createLinkInbox(act);
    inbox.bootDone(); inbox.receive('late', 'event');
    expect(act).toHaveBeenCalledWith('late', 'event');
  });
});

describe('STORY-090 the step and links', () => {
  it('STORY-090 signed out, the step never applies: the invite screens show', () => {
    for (const s of ['signin', 'invite', 'problem', 'useInvite', 'consent'] as const) expect(stepApplies(s, false), s).toBe(false);
  });
  it('STORY-090 signed in, a link\'s destination ("problem", "invite") waits behind the step; the gate, the lock and the card do not', () => {
    expect(stepApplies('problem', true)).toBe(true);
    expect(stepApplies('invite', true)).toBe(true);
    expect(stepApplies('home', true)).toBe(true);
    for (const s of ['gate', 'aboutYou', 'lock', 'emergencyWho'] as const) expect(stepApplies(s, true), s).toBe(false);
  });
});

describe('STORY-090 cold start, signed out, a used-invite link before boot is done', () => {
  it('STORY-090 the screen ends on the invite problem screen and the disclaimer gate is never entered', async () => {
    const { screenAfterSignedOut } = await import('../src/auth-route.ts');
    let screen: import('../src/secure-screens.ts').ScreenName = 'boot';
    const signedIn = false;
    const gateSeen: boolean[] = [];
    const watch = () => gateSeen.push(stepApplies(screen, signedIn));
    const inbox = createLinkInbox(() => { screen = 'invite'; watch(); /* the preview says unusable: the screen drawn is the problem screen */ screen = 'problem'; watch(); });
    inbox.receive('https://x.test/join#t=used', 'event');            // arrives while booting
    screen = 'signin'; watch();                                      // boot: no session
    screen = screenAfterSignedOut(screen, false); watch();           // a sign-out event during boot changes nothing
    inbox.bootDone();
    expect(screen).toBe('problem');
    expect(gateSeen.every((x) => x === false)).toBe(true);
  });
});
