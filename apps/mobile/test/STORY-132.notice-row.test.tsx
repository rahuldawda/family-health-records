// STORY-132 (docs/design/look/components.md, notice; design-manager, 2 January 2027), Android: in Standard a notice has 12 above and below, 16 at the sides and 12 between icon and words, and both are centred, so one line stands
// in the middle of the least height. Calm keeps 16 on all sides and starts at the top.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { elements, by } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  return new Proxy(recordingReactNative, { get: (t, k: string) => (k === 'useWindowDimensions' ? () => ({ width: 412, height: 915, scale: 1, fontScale: 1 }) : Reflect.get(t, k)) });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { Banner, ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');

const i18n = createI18n({ locale: 'en-IN' }).instance;
const draw = (el: React.ReactElement, calm: boolean) => renderToString(<I18nextProvider i18n={i18n}><LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes></I18nextProvider>);
const row = (html: string) => elements(html)[0]!.props.style as Record<string, unknown>;
const notice = (calm: boolean, error: boolean) => draw(<Banner testID="n" error={error}>One line</Banner>, calm);

describe('STORY-132 the row of a notice (Android)', () => {
  it.each([['plain', false], ['error', true]] as const)('STORY-132 Standard, %s: least height 48, 12 above and below, 16 at the sides, centred', (_n, error) => {
    const s = row(notice(false, error));
    expect(s).toMatchObject({ minHeight: 48, paddingVertical: 12, padding: 16, alignItems: 'center', flexDirection: 'row' });
    expect(by(notice(false, error), 'n')!.props.style).toMatchObject({ marginBottom: 0 });
  });
  it('STORY-132 Standard: the icon of an error stands 12 before the words and is not moved up or down', () => {
    const icon = elements(notice(false, true))[1]!.props.style as Record<string, unknown>;
    expect(icon).toMatchObject({ marginRight: 12, marginTop: 0 });
  });
  it.each([['plain', false], ['error', true]] as const)('STORY-132 Calm, %s: 16 on all sides, from the top, as it was', (_n, error) => {
    const s = row(notice(true, error));
    expect(s).toMatchObject({ padding: 16, alignItems: 'flex-start' });
    expect(s.paddingVertical).toBeUndefined(); expect(s.minHeight).toBeUndefined();
  });
});
