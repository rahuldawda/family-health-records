// STORY-014 (design sections 154 and 159): the offline note and the save notices stand straight under the answer buttons, before "More", so they never push "Yes", "No" or "Save" down; the loading reason stays under "More".
// Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { CheckValue } from '../src/review/CheckValue.tsx';
import type { Pictures } from '../src/review/pictures.ts';
import { UnreadableRow } from '../src/review/UnreadableRow.tsx';

const value = { id: 'v1', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.1, 0.8, 0.03], rawText: 'LDL Cholesterol 142 mg/dL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refLow: null, refHigh: null, refText: null, status: 'pending', origin: 'text' } as unknown as ReviewValue;
type Draw = { problem?: ReviewState['problem']; online?: boolean; canAnswer?: boolean };
const draw = (Comp: typeof CheckValue, o: Draw = {}) => renderToString(
  <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
    <Comp state={{ snackbar: null, focusSeq: 0, focus: 'title', progress: null, problem: o.problem ?? null, saving: false, lastFailed: false } as unknown as ReviewState} store={{} as ReviewStore} pictures={{} as Pictures} value={value} docDate={null} personName="Asha" forName="Asha" canAnswer={o.canAnswer ?? true} online={o.online ?? true} wide={false} calm={false} footer={<p data-testid="disclaimer">d</p>} onBack={() => {}} />
  </I18nextProvider>,
);
const order = (page: string, ids: string[]) => {
  const at = ids.map((id) => page.indexOf(`data-testid="${id}"`));
  expect(ids.filter((_, k) => at[k]! < 0), 'missing').toEqual([]);
  expect(ids.map((_, k) => k).sort((a, b) => at[a]! - at[b]!).map((k) => ids[k])).toEqual(ids);
};
const Unreadable = UnreadableRow as unknown as typeof CheckValue;

describe('STORY-014 the order on the web', () => {
  it('STORY-014 VR-2: question, Yes, No, offline note, save error, Try again, More, loading reason, disclaimer', () => {
    order(draw(CheckValue, { online: false, problem: 'saveError' }), ['review-question', 'review-yes', 'review-no', 'review-offline-reason', 'review-save-error', 'review-save-retry', 'review-more', 'review-loading-reason', 'disclaimer']);
  });
  it('STORY-014 VR-4: Save, offline note, save error, Try again, Skip, More, disclaimer', () => {
    order(draw(Unreadable, { online: false, problem: 'saveError' }), ['unreadable-save', 'review-offline-reason', 'review-save-error', 'review-save-retry', 'unreadable-skip', 'unreadable-more', 'disclaimer']);
  });
  it('STORY-014 refused and read-only: the notices follow the read-only line', () => {
    order(draw(CheckValue, { problem: 'refused' }), ['review-readonly', 'review-refused', 'disclaimer']);
    order(draw(Unreadable, { problem: 'refused' }), ['review-readonly', 'review-refused', 'disclaimer']);
    order(draw(CheckValue, { canAnswer: false }), ['review-readonly', 'disclaimer']);
  });
});
