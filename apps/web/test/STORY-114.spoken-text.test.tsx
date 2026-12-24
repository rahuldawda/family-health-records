// STORY-114 (web unit): control for the two faults of the Android Correct sheet. The web sheet has no label of its own: a screen reader reads its text, so what is on screen is what is said. Synthetic.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import type { CorrectionState, CorrectionStore, CorrectionValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { ValueStep } from '../src/corrections/ValueSheet.tsx';

const sheet = (status: CorrectionValue['status']): string => {
  const v: CorrectionValue = { id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'Total Cholesterol', markerCode: 'CHOL_TOTAL', valueOriginal: '182', unitOriginal: 'mg/dL', valueNormalised: 182, unitNormalised: 'mg/dL', refRangeText: '< 200', refLow: null, refHigh: 200, flag: null, origin: 'parser', status, version: 1, takenOn: '2026-06-14', noReport: false, docDate: '2026-06-14' };
  const state = { status: 'ready', value: v, step: 'value', fields: { markerCode: v.markerCode, value: '182', unit: 'mg/dL' }, signs: [''], fieldIssue: null, reasonCode: null, reasonText: '', reasonIssue: null, saving: false, problem: null, done: false, saved: 0, focusSeq: 0 } as unknown as CorrectionState;
  // the words a screen reader meets: the text, and any label or title on the way
  return renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}><ValueStep state={state} store={{} as CorrectionStore} value={v} online calm={false} personName="Asha" corrected={false} picture={null} /></I18nextProvider>)
    .replace(/<!-- -->/g, '').replace(/<[^>]*?(?:aria-label|title)="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]*>/g, ' ');
};
const times = (s: string, re: RegExp): number => s.match(new RegExp(re, 'gi'))?.length ?? 0;

describe('STORY-114 the Correct sheet as a screen reader reads it (web)', () => {
  it('STORY-114 a confirmed value is not called unverified, and "Report range" is there once', () => {
    const said = sheet('confirmed');
    expect(times(said, /unverified/)).toBe(0);
    expect(times(said, /report range/)).toBe(1);
  });
  it('STORY-114 an accepted value is called unverified once', () => {
    const said = sheet('auto_accepted');
    expect(times(said, /unverified/)).toBe(1);
    expect(times(said, /report range/)).toBe(1);
  });
});
