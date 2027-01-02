// STORY-008 AC-3 and STORY-011 AC-5 to AC-7 (S5-A8, Android): the first render of UP-7 "Check before saving" with suggestions, in Standard and in Calm: the same ids, words and states as the web (docs/design/contracts/S5-A8.md), with the
// phone's differences: the date is ONE field "14 3 2026" (`upload-date`), Save and Cancel are pinned after the scroll content, Save is disabled through accessibilityState (never the `disabled` prop, so it stays focusable), and
// the buttons are at least 48 dp (the banner buttons 56, Calm 64). All words come from the English catalogue. Typing, sheets and focus are driven by e2e/mobile/STORY-011-*.yaml on an emulator. Synthetic people only.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { size } from '@fhr/ui';

vi.mock('react-native', async () => (await import('./helpers/upload-rn.tsx')).recordingReactNative);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);
const { by, elements, pageText } = await import('./helpers/upload-rn.tsx');
const { UploadReview } = await import('../src/upload/UploadReview.tsx');

const ROOT = resolve(import.meta.dirname, '../../..');
const CAT: Record<string, unknown> = Object.assign({}, ...readdirSync(join(ROOT, 'packages/i18n/locales/en')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ROOT, 'packages/i18n/locales/en', f), 'utf8')) as object));
const word = (key: string, vars: Record<string, string> = {}): string => {
  const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), CAT);
  if (typeof v !== 'string') throw new Error(`no English string for ${key}`);
  return v.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? '');
};
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const TODAY = '2026-12-22';
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }, { id: 'kid', name: 'Kiran Kid', waiting: true }];
interface Found { type: string | null; date: string | null; lab: string; doctor: string; namedId: string | null }
const FOUND: Found = { type: 'lab_report', date: '2026-03-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: null };
const NOTHING: Found = { type: 'other', date: null, lab: '', doctor: '', namedId: null };
const result = { kind: 'made_smaller', beforeBytes: 2_000_000, afterBytes: 1_000_000, keptPages: 1, removedPages: 0 } as const;
const view = (o: { s?: Partial<Found>; look?: 'standard' | 'calm'; online?: boolean } = {}) => render(
  <UploadReview person="Ravi Fixture" result={result} online={o.online ?? true} saving={false} failed={false} look={o.look ?? 'standard'} onSave={() => {}} onCancel={() => {}}
    suggestions={{ ...FOUND, ...o.s } as never} people={people} personId="ravi" onlyId={null} today={TODAY} />,
);
const state = (h: string, id: string) => (by(h, id)?.props.accessibilityState ?? {}) as { disabled?: boolean; checked?: boolean };
const saveOff = (h: string) => state(h, 'upload-save').disabled === true;
const gone = (h: string, ids: string[]) => { for (const id of ids) expect(by(h, id), id).toBeUndefined(); };
const at = (h: string, id: string) => by(h, id)?.at ?? -1;
const inOrder = (h: string, ids: string[]) => { const v = ids.map((id) => at(h, id)); expect(v.every((i) => i >= 0), `every id is drawn: ${ids.filter((id) => at(h, id) < 0).join(', ')}`).toBe(true); expect([...v].sort((a, b) => a - b)).toEqual(v); };

describe('STORY-008 AC-3 the suggested type is a chip with the word Suggested', () => {
  const h = view();
  it('STORY-008 AC-3 a lab report: the chip reads Lab report, upload-type-suggested reads Suggested, and the row is a button of 48 dp or more that says the type and that it changes it', () => {
    expect(by(h, 'upload-type-chip')!.text).toBe(word('upload.type.lab_report'));
    expect(by(h, 'upload-type-suggested')!.text).toBe(word('upload.suggested'));
    gone(h, ['upload-type-help']);
    const b = by(h, 'upload-type-change')!; expect(b.props.accessibilityLabel).toBe([word('upload.type.label'), word('upload.type.lab_report'), word('upload.suggested')].join(', ')); expect(b.props.accessibilityHint).toBe(word('upload.type.change')); expect(b.props.accessibilityRole).toBe('button'); expect(Number(b.props.style.minHeight)).toBeGreaterThanOrEqual(size.target);
  });
  it('STORY-008 AC-3 edge: the suggester failed (type null): the chip says "Choose a type", no Suggested word, and Save is disabled through accessibilityState with "Choose a type first"', () => {
    const f = view({ s: { type: null } });
    expect(by(f, 'upload-type-chip')!.text).toBe(word('upload.type.choose')); gone(f, ['upload-type-suggested', 'upload-type-help']);
    expect(saveOff(f)).toBe(true); expect(by(f, 'upload-save')!.props.disabled, 'never the disabled prop').toBeUndefined();
    expect(by(f, 'upload-save-reason')!.text).toBe(word('upload.type.reason'));
  });
});

describe('STORY-011 AC-5 the date, lab and doctor are values with a Suggested word each; the person has none', () => {
  const h = view();
  it('STORY-011 AC-5 the date is one field holding "14 3 2026" with its Suggested word; the lab and doctor hold the suggested text with theirs', () => {
    expect(by(h, 'upload-date')!.props.value).toBe('14 3 2026'); expect(by(h, 'upload-date-suggested')!.text).toBe(word('upload.suggested'));
    expect(by(h, 'upload-lab')!.props.value).toBe('Example Diagnostics Lab'); expect(by(h, 'upload-lab-suggested')!.text).toBe(word('upload.suggested'));
    expect(by(h, 'upload-doctor')!.props.value).toBe('Dr. Example Referrer'); expect(by(h, 'upload-doctor-suggested')!.text).toBe(word('upload.suggested'));
    for (const id of ['upload-lab', 'upload-doctor']) expect(Number(by(h, id)!.props.maxLength), id).toBe(200);
    expect(pageText(h)).toContain(word('upload.lab')); expect(pageText(h)).toContain(word('upload.doctor')); expect(pageText(h)).toContain(word('upload.date.legend'));
  });
  it('STORY-011 AC-5 the person line names the chosen person with no Suggested word; no banner when nobody else is named; Save is on', () => {
    expect(by(h, 'upload-person-line')!.text).toBe(word('upload.personLine', { name: 'Ravi Fixture' }));
    gone(h, ['upload-person-suggested', 'upload-name-banner', 'upload-name-kept', 'upload-save-reason']); expect(saveOff(h)).toBe(false);
    expect(Number(by(h, 'upload-person-change')!.props.style.minHeight)).toBeGreaterThanOrEqual(size.target);
  });
  it('STORY-011 empty: nothing found gives empty fields, no Suggested word but the type\'s Other, no banner, and Save stays on', () => {
    const e = view({ s: NOTHING });
    expect(by(e, 'upload-date')!.props.value).toBe(''); expect(by(e, 'upload-lab')!.props.value).toBe(''); expect(by(e, 'upload-doctor')!.props.value).toBe('');
    gone(e, ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-name-banner', 'upload-save-reason']);
    expect(by(e, 'upload-type-chip')!.text).toBe(word('upload.type.other')); expect(by(e, 'upload-suggest')).toBeDefined(); expect(saveOff(e)).toBe(false);
  });
  it('STORY-011 AC-3 AC-5 (OPEN-6) a suggested date after today is not found: an empty field and no Suggested word; today itself is suggested', () => {
    const f = view({ s: { date: '2027-01-01' } }); expect(by(f, 'upload-date')!.props.value).toBe(''); gone(f, ['upload-date-suggested']);
    const t = view({ s: { date: TODAY } }); expect(by(t, 'upload-date')!.props.value).toBe('22 12 2026'); expect(by(t, 'upload-date-suggested')).toBeDefined();
  });
  it('STORY-011 AC-5 the regions come in the contract\'s order, with Save and Cancel pinned after the scroll content', () => {
    const o = view({ s: { namedId: 'asha' } });
    inOrder(o, ['upload-kept-pages', 'upload-person-change', 'upload-person-line', 'upload-type-change', 'upload-type-chip', 'upload-suggest', 'upload-name-banner', 'upload-save-reason', 'upload-save', 'upload-cancel']);
  });
});

describe('STORY-011 AC-7 the name on the report is a question, with the two profile names only', () => {
  const h = view({ s: { namedId: 'asha' } });
  it('STORY-011 AC-7 the banner says who the report looks like and who it is for; two buttons, neither chosen; the person line still says Ravi Fixture; no "kept" line yet', () => {
    expect(pageText(h)).toContain(word('upload.nameMismatch', { named: 'Asha Fixture', chosen: 'Ravi Fixture' }));
    expect(by(h, 'upload-name-keep')!.text).toBe(word('upload.nameKeep', { chosen: 'Ravi Fixture' })); expect(by(h, 'upload-name-change')!.text).toBe(word('upload.nameChange'));
    expect(by(h, 'upload-name-banner')!.props.accessibilityRole, 'a status, not an alert').not.toBe('alert');
    for (const id of ['upload-name-keep', 'upload-name-change']) { expect(by(h, id)!.props.accessibilityRole).toBe('button'); expect(Number(by(h, id)!.props.style.minHeight), id).toBeGreaterThanOrEqual(size.targetMain); }
    expect(by(h, 'upload-person-line')!.text).toBe(word('upload.personLine', { name: 'Ravi Fixture' })); gone(h, ['upload-name-kept']);
  });
  it('STORY-011 AC-7 Save is disabled through accessibilityState with "Please answer the question above."', () => {
    expect(saveOff(h)).toBe(true); expect(by(h, 'upload-save-reason')!.text).toBe(word('upload.nameAnswer'));
  });
  it('STORY-011 AC-7 (security 2.5) no id and no other person\'s name in the banner, and a person who is waiting for approval is never named', () => {
    expect(pageText(h)).not.toContain('Kiran');
    gone(view({ s: { namedId: 'kid' } }), ['upload-name-banner']);
  });
  it('STORY-011 AC-7 no banner when the named person is the chosen one, or is not among the people the user may add for', () => {
    gone(view({ s: { namedId: 'ravi' } }), ['upload-name-banner']); gone(view({ s: { namedId: 'someone-outside' } }), ['upload-name-banner']);
    expect(saveOff(view({ s: { namedId: 'someone-outside' } }))).toBe(false);
  });
});

describe('STORY-011 AC-6 the Save reasons: one line, the first missing thing in screen order', () => {
  it('STORY-011 AC-6 offline with the banner open: the offline line first, then the name question; both above Save', () => {
    const h = view({ s: { namedId: 'asha' }, online: false });
    expect(by(h, 'upload-offline-reason')).toBeDefined(); expect(by(h, 'upload-save-reason')!.text).toBe(word('upload.nameAnswer'));
    inOrder(h, ['upload-offline-reason', 'upload-save-reason', 'upload-save']); expect(saveOff(h)).toBe(true);
  });
  it('STORY-011 AC-6 with no type chosen and a name question open, one reason line names the type', () => {
    const h = view({ s: { type: null, namedId: 'asha' } });
    expect(elements(h).filter((e) => e.id === 'upload-save-reason')).toHaveLength(1); expect(by(h, 'upload-save-reason')!.text).toBe(word('upload.type.reason'));
  });
});

describe('STORY-011 AC-5 AC-6 AC-7 Calm shows fewer things, with the same ids and 64 dp buttons', () => {
  const found = view({ look: 'calm' });
  it('STORY-011 AC-5 Calm: the person line with Change, the date line with Suggested and Change, Save; no type row, no lab, no doctor, no date field, no type question', () => {
    expect(by(found, 'upload-person-line')!.text).toBe(word('upload.personLine', { name: 'Ravi Fixture' })); expect(by(found, 'upload-person-change')).toBeDefined();
    expect(by(found, 'upload-date-line')!.text).toContain('2026'); expect(by(found, 'upload-date-suggested')!.text).toBe(word('upload.suggested')); expect(by(found, 'upload-date-change')).toBeDefined();
    gone(found, ['upload-type-chip', 'upload-type-change', 'upload-lab', 'upload-doctor', 'upload-date', 'upload-type-question', 'upload-name-banner']);
    expect(Number(by(found, 'upload-save')!.props.style.minHeight)).toBe(size.targetCalm);
  });
  it('STORY-011 AC-6 Calm with no date: "No report date found" and "Choose date"', () => {
    const e = view({ look: 'calm', s: { ...NOTHING, type: 'lab_report' } });
    expect(by(e, 'upload-date-line')!.text).toBe(word('upload.date.notFound')); expect(by(e, 'upload-date-choose')).toBeDefined(); gone(e, ['upload-date-suggested', 'upload-date-change']);
  });
  it('STORY-008 AC-3 Calm asks the type only when nothing was found or the suggester failed: Other checked and Suggested, or nothing checked and Save off with the reason', () => {
    gone(found, ['upload-type-question']);
    const o = view({ look: 'calm', s: NOTHING });
    expect(by(o, 'upload-type-question')).toBeDefined(); expect(pageText(o)).toContain(word('upload.type.question'));
    for (const k of ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other']) {
      expect(state(o, `upload-type-option-${k}`).checked, k).toBe(k === 'other'); expect(by(o, `upload-type-option-${k}`)!.props.accessibilityRole, k).toBe('radio');
    }
    expect(by(o, 'upload-type-suggested')!.text).toBe(word('upload.suggested')); expect(saveOff(o)).toBe(false);
    const f = view({ look: 'calm', s: { type: null } });
    expect(state(f, 'upload-type-option-other').checked).toBe(false); gone(f, ['upload-type-suggested']); expect(saveOff(f)).toBe(true); expect(by(f, 'upload-save-reason')!.text).toBe(word('upload.type.reason'));
  });
  it('STORY-011 AC-7 Calm: the banner comes right after the person, before the type question and the date; its buttons are 64 dp', () => {
    const c = view({ look: 'calm', s: { ...NOTHING, namedId: 'asha' } });
    inOrder(c, ['upload-person-line', 'upload-person-change', 'upload-name-banner', 'upload-type-question', 'upload-date-line', 'upload-save-reason', 'upload-save', 'upload-cancel']);
    for (const id of ['upload-name-keep', 'upload-name-change']) expect(Number(by(c, id)!.props.style.minHeight), id).toBe(size.targetCalm);
  });
});
