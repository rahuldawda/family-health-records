// STORY-014 AC-1, STORY-107 AC8 (design ruling, 24 Dec 2026, tokens.md 6.0b): from 768 wide the two answers stand in one row in Standard; in Calm "No, change it" is always under "Yes, it matches".
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import type { Pictures } from '../src/review/pictures.ts';

const win = vi.hoisted(() => ({ width: 360, height: 1024, fontScale: 1 }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).makeReactNativeStub(win));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ScaleProvider } = await import('../src/kit.tsx');
const { CheckValue } = await import('../src/review/CheckValue.tsx');

const value: ReviewValue = { id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'LDL Cholesterol 142 mg/dL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' };
const state = { snackbar: null, focusSeq: 0, focus: 'title', progress: null, problem: null, saving: false, lastFailed: false } as unknown as ReviewState;
/** The style of the box that holds exactly the two answers. */
const boxStyle = (scale: 'standard' | 'calm') => {
  const html = renderToString(
    <ScaleProvider scale={scale}>
      <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
        <CheckValue state={state} store={{} as ReviewStore} pictures={{} as Pictures} value={value} docDate={null} personName="Asha" forName="Asha" canAnswer online footer={null} onBack={() => {}} />
      </I18nextProvider>
    </ScaleProvider>,
  );
  const m = /<div([^>]*)><div[^>]*><[a-z]+[^>]*data-testid="review-yes"/.exec(html);
  expect(m, 'the box around the answers').not.toBeNull();
  return m![1]!;
};

describe('STORY-107 AC8 where "Yes, it matches" and "No, change it" stand', () => {
  for (const [scale, width, fontScale, row] of [
    ['standard', 360, 1, false], ['standard', 768, 1, true], ['standard', 1280, 1, true], ['standard', 768, 2, false],
    ['calm', 360, 1, false], ['calm', 768, 1, false], ['calm', 1280, 1, false],
  ] as const) {
    it(`STORY-107 AC8 ${scale}, ${width} wide, text ${fontScale * 100}%: ${row ? 'one row' : 'stacked'}`, () => {
      win.width = width; win.fontScale = fontScale;
      const style = boxStyle(scale);
      if (row) expect(style).toContain('flex-direction:row'); else expect(style).not.toContain('flex-direction:row');
    });
  }
});
