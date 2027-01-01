// STORY-121 AC8 to AC10 (web): the invite says each thing once, names the family as a family, and reads well when nobody is named as the inviter.
import { describe, expect, it } from 'vitest';
import { InviteScreen } from '../src/InviteScreens.tsx';
import { all, byId, pageText, text } from './helpers/html.ts';
import { render } from './helpers/render.tsx';

const noop = () => {};
const draw = (preview: { familyName: string; inviterFirstName: string; memberCount: number } | null, more: object = {}) => render(<InviteScreen preview={preview} onJoin={noop} onNotNow={noop} onRetry={noop} {...more} />);
const title = (html: string) => all(html, (e) => e.tag === 'h1').map(text);

describe('STORY-121 the invite page (web)', () => {
  it('STORY-121 AC8 one title with the family, one line with who invited and how many have joined', () => {
    const html = draw({ familyName: 'Test', inviterFirstName: 'Olive', memberCount: 3 });
    expect(title(html)).toEqual(['Invite to join family "Test"']);
    expect(text(byId(html, 'invite-from'))).toBe('Olive invited you. 3 people have joined.');
    expect(text(byId(html, 'invite-adult-only'))).toBe('This invite is for someone 18 or older.');
    expect(pageText(html).match(/Test/g)).toHaveLength(1);
    expect(pageText(html)).not.toMatch(/you are invited/i);
  });
  it('STORY-121 AC9 no inviter, no count, or neither: that part is left out, and nothing is left of it', () => {
    expect(text(byId(draw({ familyName: 'Test', inviterFirstName: '', memberCount: 1 }), 'invite-from'))).toBe('1 person has joined.');
    expect(text(byId(draw({ familyName: 'Test', inviterFirstName: 'Olive', memberCount: 0 }), 'invite-from'))).toBe('Olive invited you.');
    const bare = draw({ familyName: 'Test', inviterFirstName: ' ', memberCount: 0 });
    expect(byId(bare, 'invite-from')).toBeNull();
    expect(text(byId(bare, 'invite-preview'))).toBe('Invite to join family "Test"');
    expect(byId(bare, 'invite-join')).not.toBeNull();
  });
  it('STORY-121 AC8 a family name with quotes or the word "family" is shown as it was typed', () => {
    for (const familyName of ['The Test family', 'The "Test" & Co']) expect(title(draw({ familyName, inviterFirstName: 'Olive', memberCount: 2 }))).toEqual([`Invite to join family "${familyName}"`]);
  });
  it('STORY-121 AC10 while the invite is checked, and when that fails, the title is plain and there is no "Join"', () => {
    const wait = draw(null, { loading: true }); const failed = draw(null, { failed: true });
    for (const html of [wait, failed]) { expect(title(html)).toEqual(['Join a family']); expect(byId(html, 'invite-join')).toBeNull(); expect(byId(html, 'invite-preview')).toBeNull(); }
    expect(pageText(wait)).toContain('Checking your invite...');
    expect(pageText(failed)).toContain('We could not check this invite. Try again.');
  });
  it('STORY-121 AC8 what comes next is one sentence and still says what Google gives us', () => {
    expect(pageText(draw({ familyName: 'Test', inviterFirstName: 'Olive', memberCount: 3 }))).toContain('Next: a few short privacy pages, then Google sign-in, which gives us your name, your email and the link to your profile picture.');
  });
});
