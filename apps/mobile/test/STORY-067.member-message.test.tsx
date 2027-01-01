// STORY-067 (design section 171): "already a member" arrives right after set-up, so it is not drawn as an error and says that nothing is wrong. The other invite problems stay errors.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { color } from '@fhr/ui';
import { by, elements, pageText } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { InviteProblemScreen } = await import('../src/InviteScreens.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');

const SENTENCE = 'If this invite is from your own family, you do not need it. Nothing has changed.';
type Kind = 'member' | 'unknown' | 'expired' | 'used';
const draw = (kind: Kind, look: 'standard' | 'calm') => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ScaleProvider scale={look}><InviteProblemScreen kind={kind} onBack={() => {}} /></ScaleProvider></I18nextProvider>,
);
const errorColoured = (html: string) => elements(html).filter((e) => e.props.style['color'] === color.light.error);

describe.each(['standard', 'calm'] as const)('STORY-067 the "already a member" screen (Android, %s)', (look) => {
  it('STORY-067 has the same title and "Back", the sentence, and no error mark or colour', () => {
    const html = draw('member', look);
    expect(by(html, 'invite-problem')!.text).toBe("You're already in a family");
    expect(pageText(html)).toContain(SENTENCE);
    expect(pageText(html)).toContain('Back');
    expect(errorColoured(html)).toEqual([]);
    expect(by(html, 'invite-problem')!.props.style['color']).toBe(color.light.onSurface);
  });
  it.each(['unknown', 'expired', 'used'] as const)('STORY-067 "%s" stays an error, without the sentence', (kind) => {
    const html = draw(kind, look);
    expect(by(html, 'invite-problem')!.props.style['color']).toBe(color.light.error);
    expect(errorColoured(html).length + (html.match(new RegExp(`stroke="${color.light.error}"`, 'g')) ?? []).length).toBe(2); // the mark (in Standard a drawn icon) and the title
    expect(pageText(html)).not.toContain(SENTENCE);
  });
});
