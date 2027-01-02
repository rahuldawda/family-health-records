// STORY-120 AC5 (Android): on a phone the room of the person button and the button are the same height, two lines of the name, so the emergency card below does not move when the name arrives. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const screen = vi.hoisted(() => ({ width: 360, fontScale: 1 }));
vi.mock('react-native', () => {
  const box = (p: { style?: { minHeight?: number }; testID?: string }) => <i data-id={p.testID} data-h={p.style?.minHeight} />;
  return { AccessibilityInfo: {}, Modal: 'Modal', Pressable: box, ScrollView: 'ScrollView', Text: 'span', View: box, findNodeHandle: () => null, useWindowDimensions: () => screen };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/kit.tsx', () => ({ useColors: () => ({}) }));
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ({ status: 'loading', people: [] }) }));
const { PersonBar } = await import('../src/person/PersonBar.tsx');
const { WhoseButton } = await import('../src/person/PersonSheet.tsx');

const height = (html: string) => Number(/data-h="([\d.]+)"/.exec(html)?.[1]);
// on Standard Home the name is the page's title (STORY-132 AC10): one line of it, and the emergency card stands beside it, so a second line moves no button
const menu = { onSettings: () => {}, onActivity: () => {} };
const room = (calm: boolean) => height(renderToString(<PersonBar choice={{} as never} tab="home" calm={calm} part="button" {...(calm ? {} : { menu })} />));
const button = (calm: boolean) => height(renderToString(<WhoseButton name="Venkatanarasimha Subrahmanyam" expanded={false} calm={calm} title={!calm} onOpen={() => {}} />));

describe('STORY-120 the person button on a phone', () => {
  it.each([[false, 1, 36], [true, 1, 60], [false, 2, 70], [true, 2, 60]])('STORY-120 AC5 calm %s at font scale %s: room and button are equally high, with room for the name', (calm, fontScale, line) => {
    Object.assign(screen, { width: 360, fontScale });
    expect(button(calm)).toBeGreaterThanOrEqual(calm ? line * fontScale : line);
    expect(room(calm)).toBe(button(calm));
  });
  it('STORY-120 AC5 on a wide screen the button keeps the usual height', () => {
    Object.assign(screen, { width: 800, fontScale: 1 });
    expect([room(false), button(false)]).toEqual([56, 56]);
  });
});
