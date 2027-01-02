// STORY-134 with STORY-090 (compliance, 1 January 2027): the short disclaimer on every page with values, and "Read more", which opens "About and disclaimer" over the page and comes back to it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';
import { createI18n } from '@fhr/i18n';

const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t }) }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '1.2.3' } } }));
vi.mock('react-native', () => ({ View: 'View', Text: 'Text', Pressable: 'Pressable', Modal: 'Modal', useWindowDimensions: () => ({ width: 360, height: 640, fontScale: 1 }) }));
vi.mock('../src/text.tsx', () => ({ Text: 'Text', textFamily: {} }));
vi.mock('../src/regular-sizes.tsx', () => ({ asText: (s: object) => s, useRegular: () => ({ type: { bodySmall: { size: 15, lineHeight: 20, weight: 400 } } }) }));
vi.mock('../src/kit.tsx', () => { const Box = (p: { header?: unknown; children?: unknown }) => [p.header, p.children]; return { useColors: () => ({}), useScale: () => ({ body: {} }), ScaleProvider: Box, Screen: Box, Body: 'Text', Title: 'Text', Heading: 'Text', Button: 'Pressable' }; });
vi.mock('../src/FullScreen.tsx', () => ({ FullScreen: 'FullScreen' }));
vi.mock('../src/update/UpdateSlot.tsx', () => ({ UpdateSlot: () => null }));
const { DisclaimerFooter } = await import('../src/DisclaimerFooter.tsx');
const { ReadMore } = await import('../src/read-more.tsx');

let tree: (Node | string)[] = []; let active = true; let mode: 'standard' | 'calm' | 'doctor' = 'standard';
const draw = async () => { tree = await renderSettled(<ReadMore active={active} look="standard"><DisclaimerFooter mode={mode} /></ReadMore>); };
const el = (id: string) => byTestId(tree, id);
const words = (id: string) => textOf(el(id)!.children).replace(/\s+/g, ' ').trim();
const press = async (id: string) => { (el(id)!.props.onPress as () => void)(); await draw(); };
beforeEach(() => { resetRender(); active = true; mode = 'standard'; });

describe('STORY-134 STORY-090 the short disclaimer and "Read more"', () => {
  it.each(['standard', 'calm'] as const)('STORY-134 %s: the 12 words and "Read more", with no limit of lines; TalkBack hears where it leads', async (m) => {
    mode = m; await draw();
    expect(words('disclaimer-footer')).toBe('Not a medical device. Numbers can be wrong. Always consult a doctor. Read more');
    expect(el('disclaimer-footer')!.props.numberOfLines).toBeUndefined();
    expect(el('disclaimer-more')!.props).toMatchObject({ accessibilityRole: 'link', accessibilityLabel: 'Not a medical device. Numbers can be wrong. Always consult a doctor. Read more about this app' });
    expect(Number((el('disclaimer-more')!.props.style as { minHeight: number }).minHeight)).toBeGreaterThanOrEqual(48);
  });
  it('STORY-134 Doctor Mode keeps the whole text, with nothing to press', async () => { mode = 'doctor'; await draw(); expect(words('disclaimer-footer')).toBe(i18n.t('disclaimer.footer')); expect(el('disclaimer-more')).toBeNull(); });
  it('STORY-134 "Read more" opens the whole text over the page, which stays; Back closes it', async () => {
    await draw(); await press('disclaimer-more');
    expect(words('aboutapp-body')).toBe(i18n.t('consent.read.body')); expect(words('aboutapp-bold')).toBe(i18n.t('consent.read.bold')); expect(el('disclaimer-footer')).not.toBeNull();
    await press('aboutapp-back'); expect(el('aboutapp-body')).toBeNull();
  });
  it('STORY-134 the app lock takes it away, and it does not come back by itself', async () => { await draw(); await press('disclaimer-more'); active = false; await draw(); expect(el('aboutapp-body')).toBeNull(); active = true; await draw(); expect(el('aboutapp-body')).toBeNull(); });
});
