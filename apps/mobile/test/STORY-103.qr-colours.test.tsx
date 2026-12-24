// STORY-103 AC9 (Android): the QR code is black on a white square whatever the colour set. A guard: it passes while nothing themes it.
import { describe, expect, it, vi } from 'vitest';
import { all } from './helpers/html.ts';
import { css, render } from './helpers/layout-c.tsx';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
const { QrCode } = await import('../src/QrCode.tsx');

describe('STORY-103 QR code (Android)', () => {
  it('STORY-103 AC9 only black and white', () => {
    const colours = all(render(<QrCode value="https://example.invalid/join#t=synthetic" />), (e) => !!css(e)['background-color']).map((e) => css(e)['background-color']!.toUpperCase());
    expect([...new Set(colours)].sort()).toEqual(['#000000', '#FFFFFF']);
  });
});
