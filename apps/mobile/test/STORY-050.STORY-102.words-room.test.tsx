// STORY-073 AC3 at 200% text: on the emergency card's form "Remove" goes under a medicine's name (STORY-050), and in "How the app looks" the picture of a colour goes under its words (STORY-102, docs/design/appearance.md). The
// words have the room of whole words then. The same for "<medicine> removed" beside Undo, and for what the person choice says beside Dismiss and Close (STORY-058). Measured with React Native's own Yoga source: beside each other a name had 132 dp on a 320 dp phone. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';
import { type } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { elements, by } = await import('./helpers/upload-rn.tsx');
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');
const { AppearanceGroups } = await import('../src/AppearanceChoice.tsx');
const { PersonSheet, WhoseGone } = await import('../src/person/PersonSheet.tsx');
const { TextScaleProvider } = await import('../src/text-scale.tsx');

const at200 = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><TextScaleProvider>{el}</TextScaleProvider></I18nextProvider>).replace(/<!-- -->/g, '');
const nothing = () => {};
type El = ReturnType<typeof elements>[number];
const css = (e: El) => Object.assign({}, ...[e.props.style].flat(3).filter(Boolean)) as Record<string, unknown>;
const roomy = (e: El, width: number) => { const s = css(e); expect(s).toMatchObject({ flexGrow: 1, width, maxWidth: '100%' }); expect(s.flex ?? s.flexShrink ?? s.flexBasis).toBeUndefined(); };

describe('STORY-073 AC3 words keep the room of whole words at 200% text', () => {
  it('STORY-050 a medicine on the form, with "Remove" in a row that wraps', () => {
    const html = at200(<EditEmergencyCard card={null} draft={{ ...emptyCard(), medicines: ['Testomol 500 mg'] }} canEdit editing online status="idle" onAdd={nothing} onEdit={nothing} onChange={nothing} onSave={nothing} onCancel={nothing} />);
    const remove = by(html, 'ec-remove-medicine-0')!;
    const before = elements(html).filter((e) => e.at < remove.at);
    expect(css(before.filter((e) => css(e).flexDirection === 'row').at(-1)!).flexWrap).toBe('wrap');
    roomy(before.at(-1)!, type.body.size * 8 * 2);
  });

  it.each([[false, 24], [true, 28]])('STORY-102 the words of a colour, with its radio mark beside them (Calm: %s)', (calm, mark) => {
    const html = at200(<AppearanceGroups calm={calm} />);
    const picture = elements(html).find((e) => String(e.id).startsWith('appearance-preview-'))!;
    const inRow = elements(html).filter((e) => e.at < picture.at && css(e).flexDirection === 'row').slice(-2);
    expect(css(inRow[0]!).flexWrap).toBe('wrap');
    roomy(inRow[1]!, 240 + mark + 12);
  });

  it.each([[false, 18], [true, 22]])('STORY-058 "not available any more", with "Dismiss" at the right (Calm: %s)', (calm, letters) => {
    const html = at200(<WhoseGone calm={calm} onDismiss={nothing} />);
    const words = by(html, 'whose-gone')!;
    expect(css(elements(html).filter((e) => e.at < words.at).at(-1)!)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' });
    roomy(words, letters * 8 * 2);
  });

  it('STORY-058 the title of the person choice, with "Close" at the right', () => {
    const html = at200(<PersonSheet people={[]} selectedId={null} onPick={nothing} onClose={nothing} />);
    const words = by(html, 'whose-title')!;
    expect(css(elements(html).filter((e) => e.at < words.at).at(-1)!)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' });
    roomy(words, 22 * 4.5 * 2);
  });
});
