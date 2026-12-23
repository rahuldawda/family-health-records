// STORY-014 AC-1, AC-2 (design ruling, 23 Dec 2026): the answer buttons are never pinned, so they cannot cover the picture of the paper; only the
// snackbar stays at the bottom. Rendered with react-dom/server: the screen's footer is read from the stand-in Screen.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import type { Pictures } from '../src/review/pictures.ts';
import { byId } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('../src/kit.tsx', async (orig) => ({
  ...(await orig<typeof import('../src/kit.tsx')>()),
  Screen: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) => (
    <div><div data-testid="scroll">{children}</div>{footer === undefined ? null : <div data-testid="pinned">{footer}</div>}</div>
  ),
}));
const { CheckValue } = await import('../src/review/CheckValue.tsx');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');

const value: ReviewValue = { id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'LDL Cholesterol 142 mg/dL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending' };
const state = (snackbar: ReviewState['snackbar']) => ({ snackbar, focusSeq: 0, focus: 'title', progress: null, problem: null, saving: false, lastFailed: false }) as unknown as ReviewState;
const html = (Comp: typeof CheckValue, snackbar: ReviewState['snackbar']) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <Comp state={state(snackbar)} store={{} as ReviewStore} pictures={{} as Pictures} value={value} docDate={null} personName="Asha" forName="Asha" canAnswer online footer={null} onBack={() => {}} />
  </I18nextProvider>,
);
const inside = (page: string, box: 'scroll' | 'pinned') => { const e = byId(page, box); return e ? JSON.stringify(e) : ''; };
const SCREENS = [['VR-2', CheckValue, ['review-yes', 'review-no', 'review-more']], ['VR-4', UnreadableRow, ['unreadable-save', 'unreadable-skip', 'unreadable-more']]] as const;

describe('STORY-014 the answer buttons follow the content; only the snackbar is pinned', () => {
  for (const [name, Comp, buttons] of SCREENS) {
    it(`STORY-014 AC-1 ${name}: with no snackbar nothing is pinned and every button is in the scroll`, () => {
      const page = html(Comp as typeof CheckValue, null);
      expect(byId(page, 'pinned')).toBeNull();
      for (const id of buttons) expect(inside(page, 'scroll'), id).toContain(`"${id}"`);
    });
    it(`STORY-014 AC-2 ${name}: after an answer the snackbar, and only it, is pinned`, () => {
      const page = html(Comp as typeof CheckValue, { kind: 'matches', undo: true, seq: 1 } as unknown as ReviewState['snackbar']);
      expect(inside(page, 'pinned')).toContain('"review-snackbar"');
      expect(inside(page, 'scroll')).not.toContain('"review-snackbar"');
      for (const id of buttons) expect(inside(page, 'pinned'), id).not.toContain(`"${id}"`);
    });
  }
});
