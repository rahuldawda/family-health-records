// STORY-008 AC-3 and STORY-011 AC-5 to AC-7 (S5-A8, web): the first render of UP-7 "Check before saving" with suggestions, in Standard and in Calm: what is drawn, which words, which ids, which states, from docs/design/contracts/S5-A8.md.
// All words come from the English catalogue (never repeated here). Interactions (typing, sheets, focus) are in e2e/web/STORY-011-metadata-confirm.spec.ts and STORY-008-document-type.spec.ts. Synthetic people only.
//   UploadReview props of S5-A8: suggestions { type: string | null, date: 'YYYY-MM-DD' | null, lab, doctor, namedId: string | null }, people [{ id, name, isYou?, waiting? }], personId, onlyId, types, today.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { UploadReview } from '../src/upload/UploadReview.tsx';

const ROOT = resolve(import.meta.dirname, '../../..');
const CAT: Record<string, unknown> = Object.assign({}, ...readdirSync(join(ROOT, 'packages/i18n/locales/en')).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(ROOT, 'packages/i18n/locales/en', f), 'utf8')) as object));
const word = (key: string, vars: Record<string, string> = {}): string => {
  const v = key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), CAT);
  if (typeof v !== 'string') throw new Error(`no English string for ${key}`);
  return v.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => vars[k] ?? '');
};
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const tag = (h: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(h)?.[0] ?? null;
const text = (h: string, id: string) => { const m = new RegExp(`data-testid="${id}"[^>]*>([\\s\\S]*?)</(?:div|p|section|span|h1|h2|li|button|a|strong)>`).exec(h); return m ? decode(m[1]!.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : null; };
const attr = (t: string | null, name: string) => (t === null ? null : new RegExp(`\\s${name}="([^"]*)"`, 'i').exec(t)?.[1] ?? null);
/** all the text from the element's opening tag to the end of its section (a banner holds a paragraph, an icon and two buttons) */
const section = (h: string, id: string) => { const i = h.indexOf(`data-testid="${id}"`); if (i < 0) return null; const j = h.indexOf('</section>', i); return decode(h.slice(i, j < 0 ? undefined : j).replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim(); };
const index = (h: string, id: string) => h.indexOf(`data-testid="${id}"`);

const TODAY = '2026-12-22';
const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }, { id: 'kid', name: 'Kiran Kid', waiting: true }];
interface Found { type: string | null; date: string | null; lab: string; doctor: string; namedId: string | null }
const FOUND: Found = { type: 'lab_report', date: '2026-03-14', lab: 'Example Diagnostics Lab', doctor: 'Dr. Example Referrer', namedId: null };
const NOTHING: Found = { type: 'other', date: null, lab: '', doctor: '', namedId: null };
const result = { kind: 'made_smaller', beforeBytes: 2_000_000, afterBytes: 1_000_000, keptPages: 1, removedPages: 0 } as const;
const view = (o: { s?: Partial<Found>; look?: 'standard' | 'calm'; online?: boolean; personId?: string } = {}) => render(
  <UploadReview person="Ravi Fixture" result={result} online={o.online ?? true} saving={false} failed={false} look={o.look ?? 'standard'} onSave={() => {}} onCancel={() => {}}
    suggestions={{ ...FOUND, ...o.s } as never} people={people} personId={o.personId ?? 'ravi'} onlyId={null} today={TODAY} />,
);
const saveDisabled = (h: string) => attr(tag(h, 'upload-save'), 'aria-disabled') === 'true';
const ABSENT = (h: string, ids: string[]) => { for (const id of ids) expect(tag(h, id), id).toBeNull(); };

describe('STORY-008 AC-3 the suggested type is drawn as a chip with the word Suggested', () => {
  const h = view();
  it('STORY-008 AC-3 a lab report: the chip reads Lab report, upload-type-suggested reads Suggested and is tied to the chip', () => {
    expect(text(h, 'upload-type-chip')).toBe(word('upload.type.lab_report'));
    expect(text(h, 'upload-type-suggested')).toBe(word('upload.suggested'));
    ABSENT(h, ['upload-type-help']);
    expect(attr(tag(h, 'upload-type-chip'), 'aria-describedby')).toBe(attr(tag(h, 'upload-type-suggested'), 'id'));
    expect(tag(h, 'upload-type-change')).not.toBeNull();
    expect(text(h, 'upload-type-change')).toBe(word('upload.personChange')); expect(attr(tag(h, 'upload-type-change'), 'aria-label')).toBe(word('upload.type.change'));
  });
  it('STORY-008 AC-3 the chip sits in a group labelled "Type", and Standard has no type question', () => {
    expect(h).toMatch(new RegExp(`role="group"[^>]*aria-labelledby="[^"]+"`));
    expect(h).toContain(word('upload.type.label'));
    ABSENT(h, ['upload-type-question']);
  });
  it('STORY-008 AC-3 each of the nine types has a word in the catalogue (the chip can say any of them)', () => {
    for (const k of ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other']) {
      const html = view({ s: { type: k } });
      expect(text(html, 'upload-type-chip'), k).toBe(word(`upload.type.${k}`));
    }
  });
  it('STORY-008 AC-3 edge: the suggester failed (type null): the chip says "Choose a type", no Suggested word, Save is aria-disabled with "Choose a type first"', () => {
    const f = view({ s: { type: null } });
    expect(text(f, 'upload-type-chip')).toBe(word('upload.type.choose'));
    ABSENT(f, ['upload-type-suggested', 'upload-type-help']);
    expect(saveDisabled(f)).toBe(true);
    expect(text(f, 'upload-save-reason')).toBe(word('upload.type.reason'));
    expect(attr(tag(f, 'upload-save'), 'aria-describedby')).toContain('upload-save-reason');
    expect(tag(f, 'upload-save')).not.toMatch(/\sdisabled(=|\s|>)/); // aria-disabled, never `disabled`: it stays reachable
  });
});

describe('STORY-011 AC-5 the date, lab and doctor are values with a Suggested word each; the person has none', () => {
  const h = view();
  it('STORY-011 AC-5 the date is three numeric boxes holding 14, 3 and 2026, tied to its Suggested word', () => {
    expect(attr(tag(h, 'upload-date-day'), 'value')).toBe('14'); expect(attr(tag(h, 'upload-date-month'), 'value')).toBe('3'); expect(attr(tag(h, 'upload-date-year'), 'value')).toBe('2026');
    for (const f of ['day', 'month', 'year']) expect(attr(tag(h, `upload-date-${f}`), 'inputmode')).toBe('numeric');
    expect(h).not.toContain('type="date"');
    expect(text(h, 'upload-date-suggested')).toBe(word('upload.suggested'));
    expect(h).toContain(word('upload.date.legend'));
  });
  it('STORY-011 AC-5 the lab and the doctor hold the suggested text, each with a label and its Suggested word tied by aria-describedby', () => {
    expect(attr(tag(h, 'upload-lab'), 'value')).toBe('Example Diagnostics Lab'); expect(attr(tag(h, 'upload-doctor'), 'value')).toBe('Dr. Example Referrer');
    expect(h).toContain(word('upload.lab')); expect(h).toContain(word('upload.doctor'));
    expect(text(h, 'upload-lab-suggested')).toBe(word('upload.suggested')); expect(text(h, 'upload-doctor-suggested')).toBe(word('upload.suggested'));
    expect(attr(tag(h, 'upload-lab'), 'aria-describedby')).toBe(attr(tag(h, 'upload-lab-suggested'), 'id'));
    expect(attr(tag(h, 'upload-doctor'), 'aria-describedby')).toBe(attr(tag(h, 'upload-doctor-suggested'), 'id'));
    expect(attr(tag(h, 'upload-lab'), 'maxlength')).toBe('200'); expect(attr(tag(h, 'upload-doctor'), 'maxlength')).toBe('200');
  });
  it('STORY-011 AC-5 the person line names the chosen person with no Suggested word; there is no name banner when nobody else is named', () => {
    expect(text(h, 'upload-person-line')).toBe(word('upload.personLine', { name: 'Ravi Fixture' }));
    ABSENT(h, ['upload-person-suggested', 'upload-name-banner', 'upload-name-kept', 'upload-save-reason']);
    expect(saveDisabled(h)).toBe(false);
  });
  it('STORY-011 AC-5 the regions come in the contract\'s order: person, type, suggestions, banner, the result lines, Save', () => {
    const open = view({ s: { namedId: 'asha' } });
    const order = ['upload-person-line', 'upload-person-change', 'upload-type-chip', 'upload-type-change', 'upload-suggest', 'upload-name-banner', 'upload-kept-pages', 'upload-save-reason', 'upload-save', 'upload-cancel'].map((id) => index(open, id));
    expect(order.every((i) => i >= 0), 'every region is drawn').toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
  it('STORY-011 empty: nothing found draws empty fields, no Suggested word but the type\'s Other, no banner, and Save stays on', () => {
    const e = view({ s: NOTHING });
    for (const f of ['day', 'month', 'year']) expect(attr(tag(e, `upload-date-${f}`), 'value')).toBe('');
    expect(attr(tag(e, 'upload-lab'), 'value')).toBe(''); expect(attr(tag(e, 'upload-doctor'), 'value')).toBe('');
    ABSENT(e, ['upload-date-suggested', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-name-banner', 'upload-save-reason']);
    expect(text(e, 'upload-type-chip')).toBe(word('upload.type.other'));
    expect(tag(e, 'upload-suggest'), 'the Suggestions region is there even when every field is empty').not.toBeNull();
    expect(saveDisabled(e)).toBe(false);
  });
  it('STORY-011 AC-3 AC-5 (OPEN-6) a suggested date after today is treated as not found: empty boxes and no Suggested word', () => {
    const f = view({ s: { date: '2027-01-01' } });
    for (const x of ['day', 'month', 'year']) expect(attr(tag(f, `upload-date-${x}`), 'value')).toBe('');
    ABSENT(f, ['upload-date-suggested']);
    const today = view({ s: { date: TODAY } });
    expect(attr(tag(today, 'upload-date-year'), 'value')).toBe('2026'); expect(tag(today, 'upload-date-suggested')).not.toBeNull();
  });
  it('STORY-011 AC-5 only the fields found carry a word: a lab with no doctor gives the lab word and no doctor word', () => {
    const f = view({ s: { doctor: '' } });
    expect(tag(f, 'upload-lab-suggested')).not.toBeNull(); ABSENT(f, ['upload-doctor-suggested']);
  });
});

describe('STORY-011 AC-7 the name on the report is a question: the banner, with the two profile names only', () => {
  const h = view({ s: { namedId: 'asha' } });
  it('STORY-011 AC-7 the banner says "The name on this report looks like Asha Fixture. Is it for Ravi Fixture?" and is a status, not an alert', () => {
    expect(section(h, 'upload-name-banner')).toContain(word('upload.nameMismatch', { named: 'Asha Fixture', chosen: 'Ravi Fixture' }));
    expect(attr(tag(h, 'upload-name-banner'), 'role')).not.toBe('alert');
  });
  it('STORY-011 AC-7 two buttons, neither chosen: "Yes, keep Ravi Fixture" and "Change person"; the person line still says Ravi Fixture', () => {
    expect(text(h, 'upload-name-keep')).toBe(word('upload.nameKeep', { chosen: 'Ravi Fixture' }));
    expect(text(h, 'upload-name-change')).toBe(word('upload.nameChange'));
    expect(h).not.toContain('aria-pressed="true"'); expect(h).not.toMatch(/data-testid="upload-name-(keep|change)"[^>]*autofocus/i);
    expect(text(h, 'upload-person-line')).toBe(word('upload.personLine', { name: 'Ravi Fixture' }));
    expect(tag(h, 'upload-name-kept')).toBeNull();
  });
  it('STORY-011 AC-7 Save is aria-disabled with the reason "Please answer the question above." tied to it', () => {
    expect(saveDisabled(h)).toBe(true);
    expect(text(h, 'upload-save-reason')).toBe(word('upload.nameAnswer'));
    expect(attr(tag(h, 'upload-save'), 'aria-describedby')).toContain('upload-save-reason');
  });
  it('STORY-011 AC-7 (security 2.5) the banner holds the names of the two profiles and nothing else: no id, no other person\'s name, even one waiting for approval', () => {
    const t = section(h, 'upload-name-banner')!;
    expect(t).not.toContain('Kiran'); expect(t).not.toMatch(/\b(asha|ravi|kid)\b(?!\s)/); // ids are not shown
    const html = view({ s: { namedId: 'kid' } });
    expect(tag(html, 'upload-name-banner'), 'a person who is not allowed (waiting) is never named').toBeNull();
  });
  it('STORY-011 AC-7 no banner when the named person is the chosen one, or when the id is not among the people the user may add for', () => {
    expect(tag(view({ s: { namedId: 'ravi' } }), 'upload-name-banner')).toBeNull();
    expect(tag(view({ s: { namedId: 'someone-outside' } }), 'upload-name-banner')).toBeNull();
    expect(saveDisabled(view({ s: { namedId: 'someone-outside' } }))).toBe(false);
  });
  it('STORY-011 AC-7 the banner buttons are full-size buttons (the Save class of 56 px; Calm 64)', () => {
    expect(attr(tag(h, 'upload-name-keep'), 'class')).toContain('upload-save'); expect(attr(tag(h, 'upload-name-change'), 'class')).toContain('upload-save');
    const c = view({ s: { namedId: 'asha' }, look: 'calm' });
    expect(attr(tag(c, 'upload-name-keep'), 'class')).toContain('upload-save--calm'); expect(attr(tag(c, 'upload-name-change'), 'class')).toContain('upload-save--calm');
  });
});

describe('STORY-011 AC-6 the Save reasons: one line, the first missing thing in screen order', () => {
  it('STORY-011 AC-6 offline: the offline line comes first, then the name question; Save is described by both', () => {
    const h = view({ s: { namedId: 'asha' }, online: false });
    expect(text(h, 'upload-offline-reason')).toBe(word('upload.offlineSave'));
    expect(text(h, 'upload-save-reason')).toBe(word('upload.nameAnswer'));
    expect(index(h, 'upload-offline-reason')).toBeLessThan(index(h, 'upload-save-reason'));
    expect(index(h, 'upload-save-reason')).toBeLessThan(index(h, 'upload-save'));
    const d = attr(tag(h, 'upload-save'), 'aria-describedby')!;
    expect(d).toContain('upload-offline-reason'); expect(d).toContain('upload-save-reason');
    expect(d.indexOf('upload-offline-reason')).toBeLessThan(d.indexOf('upload-save-reason'));
  });
  it('STORY-011 AC-6 offline alone: only the offline line (no reason line) and Save is aria-disabled', () => {
    const h = view({ online: false });
    expect(tag(h, 'upload-offline-reason')).not.toBeNull(); ABSENT(h, ['upload-save-reason']); expect(saveDisabled(h)).toBe(true);
  });
  it('STORY-011 AC-6 with no type chosen and a name question open, the one reason line names the type', () => {
    const h = view({ s: { type: null, namedId: 'asha' } });
    expect(h.match(/data-testid="upload-save-reason"/g)).toHaveLength(1);
    expect(text(h, 'upload-save-reason')).toBe(word('upload.type.reason'));
  });
});

describe('STORY-011 AC-5 AC-6 AC-7 Calm shows fewer things, with the same ids', () => {
  const found = view({ look: 'calm' });
  it('STORY-011 AC-5 Calm: the person line with its Change button, the date line with its Suggested word and its Change button, Save; no type row, no lab, no doctor, no date boxes', () => {
    expect(text(found, 'upload-person-line')).toBe(word('upload.personLine', { name: 'Ravi Fixture' }));
    expect(tag(found, 'upload-person-change')).not.toBeNull();
    expect(text(found, 'upload-date-line')).toContain(word('upload.date.calmLine', { date: '' }).trim());
    expect(text(found, 'upload-date-line')).toContain('2026');
    expect(text(found, 'upload-date-suggested')).toBe(word('upload.suggested'));
    expect(tag(found, 'upload-date-change')).not.toBeNull();
    ABSENT(found, ['upload-type-chip', 'upload-type-change', 'upload-lab', 'upload-doctor', 'upload-lab-suggested', 'upload-doctor-suggested', 'upload-date-day', 'upload-type-question', 'upload-name-banner']);
    expect(saveDisabled(found)).toBe(false);
    expect(attr(tag(found, 'upload-save'), 'class')).toContain('upload-save--calm');
  });
  it('STORY-011 AC-6 Calm with no date found: "Date of report: not found" and a "Choose date" button, no Suggested word', () => {
    const e = view({ look: 'calm', s: { ...NOTHING, type: 'lab_report' } });
    expect(text(e, 'upload-date-line')).toBe(word('upload.date.notFound'));
    expect(tag(e, 'upload-date-choose')).not.toBeNull(); ABSENT(e, ['upload-date-suggested', 'upload-date-change']);
  });
  it('STORY-008 AC-3 Calm asks the type only when nothing was found (Other) or the suggester failed: the question with nine large buttons, Other checked and marked Suggested, or nothing checked and Save off', () => {
    ABSENT(found, ['upload-type-question']);
    const o = view({ look: 'calm', s: NOTHING });
    expect(tag(o, 'upload-type-question')).not.toBeNull(); expect(o).toContain(word('upload.type.question'));
    for (const k of ['lab_report', 'prescription', 'imaging_report', 'discharge_summary', 'consultation_note', 'vaccination', 'bill', 'insurance_policy', 'other']) {
      expect(attr(tag(o, `upload-type-option-${k}`), 'aria-checked'), k).toBe(k === 'other' ? 'true' : 'false');
      expect(attr(tag(o, `upload-type-option-${k}`), 'role'), k).toBe('radio');
    }
    expect(text(o, 'upload-type-suggested')).toBe(word('upload.suggested')); expect(saveDisabled(o)).toBe(false);
    const f = view({ look: 'calm', s: { type: null } });
    for (const k of ['lab_report', 'other']) expect(attr(tag(f, `upload-type-option-${k}`), 'aria-checked'), k).toBe('false');
    ABSENT(f, ['upload-type-suggested']); expect(saveDisabled(f)).toBe(true); expect(text(f, 'upload-save-reason')).toBe(word('upload.type.reason'));
  });
  it('STORY-011 AC-7 Calm: the banner comes first after the person (before the type question and the date), with the same words', () => {
    const c = view({ look: 'calm', s: { ...NOTHING, namedId: 'asha' } });
    expect(section(c, 'upload-name-banner')).toContain(word('upload.nameMismatch', { named: 'Asha Fixture', chosen: 'Ravi Fixture' }));
    const order = ['upload-person-line', 'upload-person-change', 'upload-name-banner', 'upload-type-question', 'upload-date-line', 'upload-save-reason', 'upload-save', 'upload-cancel'].map((id) => index(c, id));
    expect(order.every((i) => i >= 0)).toBe(true); expect([...order].sort((a, b) => a - b)).toEqual(order);
  });
});
