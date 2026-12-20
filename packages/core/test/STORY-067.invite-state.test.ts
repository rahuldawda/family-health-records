// STORY-067 AC7, AC13 (react-developer): a preview is never reused for a later link. The same link opened twice asks twice, a second
// answer of invite_unusable shows the problem, a late answer for an older link is ignored, and clearing forgets everything.
import { describe, expect, it } from 'vitest';
import { clearInvite, inviteView, noInvite, openInvite, retryInvite, withPreview } from '../src/invite-state.ts';

const ok = { kind: 'ok' as const, preview: { familyName: 'Test family', inviterFirstName: 'Olive', memberCount: 1 } };

describe('STORY-067 invite link state', () => {
  it('STORY-067 the same link opened twice starts a new check each time, and the second answer invite_unusable shows the problem', () => {
    let s = openInvite(noInvite, 'TOKEN');
    const first = s.seq;
    s = withPreview(s, first, ok);
    expect(inviteView(s)).toBe('ok');
    s = openInvite(s, 'TOKEN'); // the same token again
    expect(s.seq).not.toBe(first);
    expect(inviteView(s)).toBe('loading'); // the old answer is not shown
    s = withPreview(s, s.seq, { kind: 'unusable' });
    expect(inviteView(s)).toBe('problem');
  });

  it('STORY-067 an answer for an older link is ignored', () => {
    let s = openInvite(noInvite, 'A');
    const old = s.seq;
    s = openInvite(s, 'B');
    s = withPreview(s, old, ok);
    expect(inviteView(s)).toBe('loading');
  });

  it('STORY-067 retry asks again, and a failed check is not a problem screen', () => {
    let s = withPreview(openInvite(noInvite, 'A'), 1, { kind: 'failed' });
    expect(inviteView(s)).toBe('failed');
    s = retryInvite(s);
    expect(inviteView(s)).toBe('loading');
  });

  it('STORY-067 signing out or leaving clears the token and the preview', () => {
    const s = clearInvite(withPreview(openInvite(noInvite, 'A'), 1, ok));
    expect(s).toMatchObject({ token: null, value: null });
    expect(inviteView(s)).toBe('none');
  });
});
