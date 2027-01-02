// STORY-014 with OD-037 (design-manager section 115), web: "Change this value" has the sign control; the form of an unreadable row holds the result as printed (STORY-127). Made-up values.
import { renderToString } from 'react-dom/server';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import type { ReviewState, ReviewStore, ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';

vi.mock('../src/review/ValueFrame.tsx', () => ({ ValueFrame: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../src/review/Notices.tsx', () => ({ SaveNotices: () => null, Snack: () => null }));
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');

const html = (node: ReactNode) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{node}</I18nextProvider>).replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const value = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: 'v-1', documentId: 'd-1', profileId: 'p-1', pageNo: 1, bbox: null, rawText: 'LDL <50', markerCode: 'LDL_C', valueOriginal: '<50', unitOriginal: 'mg/dL', valueNormalised: null, unitNormalised: null, refRangeText: null, refLow: null, refHigh: null, flag: null, origin: 'parser', status: 'pending', ...o });
const state = { saving: false, problem: null, snackbar: null } as unknown as ReviewState;
const change = (v: ReviewValue) => html(<ChangeValue state={state} store={{} as ReviewStore} value={v} online onClose={() => {}} />);
const unreadable = (v: ReviewValue) => html(<UnreadableRow {...({ state, store: {}, pictures: {}, value: v, docDate: null, personName: 'Asha', forName: 'Asha', canAnswer: true, online: true, wide: false, calm: false, footer: null, onBack: () => {} } as unknown as Parameters<typeof UnreadableRow>[0])} />);

describe('STORY-014 the sign of a changed result (web)', () => {
  it.each([['review-change', change]] as const)('STORY-014 %s: the field holds the number, the sign is chosen between it and the unit', (id, draw) => {
    const out = draw(value());
    expect(out).toMatch(new RegExp(`data-testid="${id}-value"[^>]*value="50"`));
    expect(out.indexOf(`${id}-value"`)).toBeLessThan(out.indexOf(`${id}-sign"`));
    expect(out.indexOf(`${id}-sign"`)).toBeLessThan(out.indexOf(`${id}-unit"`));
    expect(out).toContain('Sign before the number');
    expect(out).toMatch(new RegExp(`<option[^>]*data-testid="${id}-sign-lt"[^>]*selected=""[^>]*>Less than \\(<\\)<`));
    expect(out).not.toContain(`${id}-sign-lte`);
    expect(draw(value({ valueOriginal: '142' }))).toMatch(new RegExp(`<option[^>]*data-testid="${id}-sign-none"[^>]*selected=""`));
  });
  it('STORY-014 STORY-127 the form of a row that needs typing holds the result as printed, sign and all', () => {
    const out = unreadable(value());
    expect(out).toMatch(/data-testid="unreadable-value"[^>]*value="<50"/);
    expect(out).not.toContain('unreadable-sign');
  });
});
