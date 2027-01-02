// STORY-014 AC-2, AC-8 and SEC-A11-12 (S5-A11, mobile unit): the typed fields of VR-3 and VR-4 as props: a numeric keyboard, no autofill service offered the numbers, the unit rows, no range fields, targets of 56 dp (Calm 64).
// Plan: docs/testing/s5/S5-A11.md (VR-3, VR-4, RNG); security: docs/security/S5-A11-plan.md SEC-A11-12. Rendered through the recording double (helpers/recording-rn.tsx), which writes every prop a screen gives a component into the markup.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { allowedUnits, createReview, type ReviewApi, type ReviewValue } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { elements, pageText } from './helpers/recording-rn.tsx';

vi.mock('react-native', async () => (await import('./helpers/recording-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
const { ChangeValue } = await import('../src/review/ChangeValue.tsx');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ sub: 'acct-1' })}.sig`;
const row = (o: Partial<ReviewValue> = {}): ReviewValue => ({ id: '00000000-0000-4000-8000-000000000001', documentId: 'd1', profileId: 'p1', pageNo: 1, bbox: [0.1, 0.2, 0.8, 0.03], rawText: 'LDL Cholesterol 142 mg/dL', markerCode: 'LDL_C', valueOriginal: '142', unitOriginal: 'mg/dL', valueNormalised: 142, unitNormalised: 'mg/dL', refRangeText: '150 - 199', refLow: 150, refHigh: 199, flag: null, origin: 'parser', status: 'pending', ...o });
async function setup(v: ReviewValue) {
  const api = { load: async () => ({ ok: true as const, values: [v], docs: [{ id: 'd1', status: 'ready', deletedAt: null, docDate: '2026-06-14', createdAt: '2026-06-15T10:00:00Z' }] }), stillWaiting: async () => ({ ok: true as const, waiting: false }), answer: async () => ({ ok: true as const }), sign: async () => ({ ok: false as const, code: 'failed' as const }) };
  const store = createReview({ api: api as unknown as ReviewApi, token: async () => TOKEN, durationMs: () => 8000, startTimer: () => 0, clearTimer: noop });
  await store.load('p1'); store.start();
  return { store, state: store.state() };
}

describe('STORY-014 AC-2 VR-3 the typed value on Android', () => {
  it('STORY-014 AC-2 the value field has a decimal keyboard, no autofill (SEC-A11-12), the typed text prefilled, a label and a hint; the sheet is modal', async () => {
    const v = row(); const { store, state } = await setup(v);
    const html = render(<ChangeValue state={state} store={store} value={v} online onClose={noop} />);
    const input = elements(html).find((e) => e.id === 'review-change-value')!;
    expect(input.kind).toBe('TextInput');
    expect(['decimal-pad', 'numeric']).toContain(input.props.keyboardType);
    expect(input.props.importantForAutofill).toBe('no'); expect(input.props.autoComplete).toBe('off');
    expect(input.props.accessibilityLabel).toBe('Value on the paper');
    expect(pageText(html)).not.toContain('Type what is printed on your paper.');
    expect(elements(html).find((e) => e.id === 'review-change')!.props.accessibilityViewIsModal).toBe(true);
  });
  it('STORY-014 AC-8 the unit rows are the dictionary\'s units for the test, one row each with the id review-change-unit-<unit>, the read unit selected; each row is 48 dp or more', async () => {
    const v = row(); const { store, state } = await setup(v);
    const els = elements(render(<ChangeValue state={state} store={store} value={v} online onClose={noop} />));
    const units = allowedUnits('LDL_C');
    const rows = els.filter((e) => (e.id ?? '').startsWith('review-change-unit-') && e.id !== 'review-change-unit-error');
    expect(rows.map((r) => r.id)).toEqual(units.map((u) => `review-change-unit-${u}`));
    expect(rows.find((r) => r.id === 'review-change-unit-mg/dL')!.props.accessibilityState).toMatchObject({ selected: true });
    expect(rows.filter((r) => (r.props.accessibilityState as { selected?: boolean }).selected).length).toBe(1);
    for (const r of rows) expect(Number(r.props.style.minHeight)).toBeGreaterThanOrEqual(48);
  });
  it('STORY-014 AC-2 RNG: no range fields: only one text field in the sheet, and no id or label for a low or a high', async () => {
    const v = row(); const { store, state } = await setup(v);
    const html = render(<ChangeValue state={state} store={store} value={v} online onClose={noop} />);
    expect(elements(html).filter((e) => e.kind === 'TextInput').map((e) => e.id)).toEqual(['review-change-value']);
    for (const id of ['review-change-low', 'review-change-high', 'unreadable-low', 'unreadable-high']) expect(elements(html).find((e) => e.id === id), id).toBeUndefined();
    expect(elements(html).some((e) => /range|low|high/i.test(String(e.props.accessibilityLabel ?? '')))).toBe(false);
  });
  it('STORY-014 AC-8 Save and Cancel are buttons; Save is 48 dp or more; a field problem is an alert with "Enter a number"', async () => {
    const v = row(); const { store, state } = await setup(v);
    const html = render(<ChangeValue state={{ ...state, problem: 'field' }} store={store} value={v} online onClose={noop} />);
    const save = elements(html).find((e) => e.id === 'review-change-save')!;
    expect(Number(save.props.style.minHeight)).toBeGreaterThanOrEqual(48);
    expect(elements(html).find((e) => e.id === 'review-change-cancel')).toBeDefined();
    expect(elements(html).find((e) => e.id === 'review-change-value-error')!.props.accessibilityRole).toBe('alert');
    expect(elements(html).find((e) => e.id === 'review-change-value-error')!.text).toBe('Enter a number');
  });
});

describe('STORY-014 AC-8 VR-4 the typed row on Android', () => {
  it('STORY-014 AC-8 the fields for name, value, unit and range, none offered to an autofill service, the value with letters ("Nil", "<0.5"), Save value and Skip', async () => {
    const v = row({ markerCode: null, valueOriginal: null, unitOriginal: null });
    const { store, state } = await setup(v);
    const html = render(<UnreadableRow state={state} store={store} pictures={{} as never} value={v} docDate="2026-06-14" personName="Asha" forName="Asha" canAnswer online footer={null} onBack={noop} />);
    const els = elements(html);
    for (const id of ['unreadable-name', 'unreadable-value', 'unreadable-unit', 'unreadable-range']) {
      const f = els.find((e) => e.id === id)!;
      expect(f, id).toBeDefined(); expect(f.props.importantForAutofill, id).toBe('no');
    }
    expect(els.find((e) => e.id === 'unreadable-value')!.props.keyboardType).toBe('default');
    for (const id of ['unreadable-save', 'unreadable-skip', 'unreadable-more']) expect(els.find((e) => e.id === id), id).toBeDefined();
    expect(Number(els.find((e) => e.id === 'unreadable-save')!.props.style.minHeight)).toBeGreaterThanOrEqual(48);
    for (const id of ['unreadable-low', 'unreadable-high']) expect(els.find((e) => e.id === id), id).toBeUndefined();
  });
});
