// STORY-067 (design section 171): "already a member" arrives right after set-up, so it is not drawn as an error and says that nothing is wrong. The other invite problems stay errors.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { InviteProblemScreen } from '../src/InviteScreens.tsx';

const SENTENCE = 'If this invite is from your own family, you do not need it. Nothing has changed.';
const draw = (kind: 'member' | 'unknown' | 'expired' | 'used') => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><InviteProblemScreen kind={kind} onBack={() => {}} /></I18nextProvider>,
);

describe('STORY-067 the "already a member" screen (web)', () => {
  it('STORY-067 has the same title and "Back", the sentence, and no error mark or colour', () => {
    const html = draw('member');
    expect(html).toContain('You&#x27;re already in a family');
    expect(html).toContain(SENTENCE);
    expect(html).toContain('>Back</button>');
    expect(html).not.toContain('error'); // the mark and the colour both come from the error classes
  });
  it.each(['unknown', 'expired', 'used'] as const)('STORY-067 "%s" stays an error, without the sentence', (kind) => {
    const html = draw(kind);
    expect(html).toContain('page-title-error');
    expect(html).not.toContain(SENTENCE);
  });
});
