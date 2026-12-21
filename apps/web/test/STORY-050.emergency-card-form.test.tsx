// STORY-050 AC6, AC7, the edge cases and compliance (web, S5-B2): the emergency card, read-only and the edit form (EC-3). Component under test: apps/web/src/emergency/EditEmergencyCard.tsx
//   EditEmergencyCard({ card: EmergencyCardInput | null, canEdit, editing, draft?: EmergencyCardInput, online, status: 'idle' | 'saving' | 'failed', errors?: { bloodGroup?, phone?, contact? }, onAdd, onEdit, onChange(draft), onSave, onCancel })
//   Read-only (editing false): test ids ec-empty ("No emergency card yet"), ec-add ("Add", editors only), ec-edit ("Edit card", editors only), ec-blood-group, ec-allergies, ec-conditions, ec-medicines, ec-contact (the label),
//     ec-contact-name, ec-contact-relationship, ec-contact-phone: an empty field says "Not recorded", never blank, never "None" or "No allergies" or "Unknown" (Unknown is a choice the person made).
//   Form (editing true, editors only): ec-form; ec-input-blood-group (a select of the nine values); ec-input-allergy with ec-add-allergy, the same for condition and medicine; ec-remove-allergy-<n> (and condition, medicine);
//     ec-input-contact-name, ec-input-contact-relationship, ec-input-contact-phone; the tick ec-told ("I have told them"); ec-save, ec-cancel; ec-offline, ec-save-failed, ec-error-blood-group, ec-error-phone, ec-error-contact.
// Text from the design (docs/design/mobile/emergency-card.md EC-3) and the story. OD-023: EC-3 is a Standard screen: main controls 56, never the Calm 64. Synthetic data only. Contract: docs/testing/s5/S5-B2.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { BLOOD_GROUPS, emptyCard } from '@fhr/core';
import { EditEmergencyCard } from '../src/emergency/EditEmergencyCard.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const base = { card: null as never, canEdit: true, editing: false, online: true, status: 'idle' as const, onAdd: noop, onEdit: noop, onChange: noop, onSave: noop, onCancel: noop };
const draw = (o: Record<string, unknown> = {}) => render(<EditEmergencyCard {...base} {...o} />);
const filled = { bloodGroup: 'B+', allergies: ['Penicillin', 'Peanuts'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg morning'], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } };
const text = (html: string, id: string) => { const m = new RegExp(`data-testid="${id}"[^>]*>([\\s\\S]*?)</(?:div|p|section|span|ul|dl|li|button)>`).exec(html); return m ? m[1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null; };
const FIELDS = ['ec-blood-group', 'ec-allergies', 'ec-conditions', 'ec-medicines', 'ec-contact-name', 'ec-contact-relationship', 'ec-contact-phone'];
const css = readFileSync(resolve(import.meta.dirname, '../src/styles.css'), 'utf8');
const rule = (sel: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(',').some((x) => x.trim() === sel)).map((m) => m[2]).join(' ');

describe('STORY-050 edge: no card yet', () => {
  it('STORY-050 edge: a viewer, or a member looking at someone else\'s card, sees "No emergency card yet" and no Add button', () => {
    const html = draw({ canEdit: false });
    expect(text(html, 'ec-empty')).toBe('No emergency card yet');
    expect(html).not.toMatch(/data-testid="ec-(add|edit|form|save)"/);
  });
  it('STORY-050 edge: an editor sees the same words and an "Add" action', () => {
    const html = draw({ canEdit: true });
    expect(text(html, 'ec-empty')).toBe('No emergency card yet');
    expect(text(html, 'ec-add')).toBe('Add');
  });
});

describe('STORY-050 AC6 an empty card shows "Not recorded" in every empty field', () => {
  const html = draw({ card: emptyCard() });
  it.each(FIELDS)('STORY-050 AC6 %s says "Not recorded", and nothing else that could be read as a fact', (id) => {
    expect(text(html, id)).toContain('Not recorded');
    expect(text(html, id)).not.toMatch(/\bNone\b|No allergies|No conditions|No medicines|Unknown|N\/A|--|\bnull\b|undefined/);
  });
  it('STORY-050 AC6 the page is not blank anywhere: every field has its label in front of the words, and there is no empty element for a field', () => {
    for (const label of ['Blood group', 'Allergies', 'Conditions', 'Medicines', 'Relationship', 'Phone number']) expect(html, label).toContain(label);
    for (const id of FIELDS) expect(text(html, id)?.length ?? 0).toBeGreaterThan(0);
  });
  it('STORY-050 compliance 1: the contact is labelled "Emergency contact (not a user of this app)", once', () => {
    expect(text(html, 'ec-contact')).toBe('Emergency contact (not a user of this app)');
    expect(html.split('Emergency contact (not a user of this app)').length - 1).toBe(1);
  });
  it('STORY-050 AC6 "Unknown" is shown when the person chose it, and only then', () => {
    expect(text(draw({ card: { ...emptyCard(), bloodGroup: 'Unknown' } }), 'ec-blood-group')).toContain('Unknown');
    expect(text(draw({ card: { ...emptyCard(), bloodGroup: 'Unknown' } }), 'ec-blood-group')).not.toContain('Not recorded');
  });
});

describe('STORY-050 a card with values, read-only', () => {
  const html = draw({ card: filled });
  it('STORY-050 AC1 every value is shown, each list item on its own, and the contact next to its label', () => {
    expect(text(html, 'ec-blood-group')).toContain('B+');
    expect(html).toMatch(/<li[^>]*>Penicillin<\/li>[\s\S]*<li[^>]*>Peanuts<\/li>/);
    expect(text(html, 'ec-conditions')).toContain('Type 2 diabetes'); expect(text(html, 'ec-medicines')).toContain('Metformin 500 mg morning');
    expect(text(html, 'ec-contact-name')).toContain('Asha Synthetic'); expect(text(html, 'ec-contact-relationship')).toContain('Daughter'); expect(text(html, 'ec-contact-phone')).toContain('+91 98765 43210');
    expect(html).not.toContain('Not recorded');
  });
  it('STORY-050 edge: an editor has "Edit card"; a viewer, or a member on someone else\'s card, has read-only and no edit control', () => {
    expect(text(draw({ card: filled, canEdit: true }), 'ec-edit')).toBe('Edit card');
    expect(draw({ card: filled, canEdit: false })).not.toMatch(/data-testid="ec-(edit|add|form|save)"|<input|<select|<textarea/);
  });
});

describe('STORY-050 AC7 the form: every input has a label, targets are big enough, the list is fixed', () => {
  const html = draw({ card: filled, editing: true });
  it('STORY-050 AC7 every input, select and textarea has a screen-reader label: a label that points at it, or an aria-label (the tick and the buttons too)', () => {
    const controls = [...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)];
    expect(controls.length).toBeGreaterThanOrEqual(8);
    for (const [, tag, attrs] of controls) {
      const id = /\bid="([^"]+)"/.exec(attrs!)?.[1];
      const labelled = /\baria-label="[^"]+"/.test(attrs!) || /\baria-labelledby="[^"]+"/.test(attrs!) || (id !== undefined && new RegExp(`<label[^>]*\\bfor="${id}"`).test(html));
      expect(labelled, `${tag} ${attrs}`).toBe(true);
    }
    for (const b of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect((b[2]!.replace(/<[^>]+>/g, '').trim() + (/aria-label="([^"]*)"/.exec(b[1]!)?.[1] ?? '')).length, b[0]).toBeGreaterThan(0);
  });
  it('STORY-050 AC7 the labels are the design\'s words', () => {
    for (const label of ['Blood group', 'Allergies', 'Conditions', 'Medicines', 'Emergency contact name', 'Relationship', 'Phone number', 'I have told them']) expect(html, label).toContain(label);
    for (const b of ['Add allergy', 'Add condition', 'Add medicine', 'Save']) expect(html, b).toContain(b);
  });
  it('STORY-050 EC-3 the blood group is a fixed list, no typing: a select with the nine values and nothing else (an empty first choice says "Not recorded")', () => {
    const sel = /<select\b[^>]*data-testid="ec-input-blood-group"[^>]*>([\s\S]*?)<\/select>/.exec(html);
    expect(sel, 'a select').not.toBeNull();
    const opts = [...sel![1]!.matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((m) => ({ value: /value="([^"]*)"/.exec(m[1]!)?.[1] ?? m[2]!, label: m[2]!.trim() }));
    expect(opts.filter((o) => o.value !== '').map((o) => o.value)).toEqual([...BLOOD_GROUPS]);
    for (const o of opts.filter((o) => o.value === '')) expect(o.label).toBe('Not recorded');
    expect(sel![0]).toMatch(/<option[^>]*selected[^>]*>B\+<\/option>|<option[^>]*value="B\+"[^>]*selected|<option[^>]*selected[^>]*value="B\+"/);
  });
  it('STORY-050 EC-3 the phone field has the phone keyboard; the lists add one item at a time, and each item has a Remove button that names the item', () => {
    expect(html).toMatch(/data-testid="ec-input-contact-phone"[^>]*type="tel"|type="tel"[^>]*data-testid="ec-input-contact-phone"/);
    for (const [kind, items] of [['allergy', ['Penicillin', 'Peanuts']], ['condition', ['Type 2 diabetes']], ['medicine', ['Metformin 500 mg morning']]] as const) {
      expect(html, kind).toContain(`data-testid="ec-input-${kind}"`); expect(html, kind).toContain(`data-testid="ec-add-${kind}"`);
      items.forEach((item, n) => { const b = new RegExp(`<button\\b[^>]*data-testid="ec-remove-${kind}-${n}"[^>]*>`).exec(html); expect(b, `${kind} ${n}`).not.toBeNull(); expect(b![0] + html.slice(html.indexOf(b![0]), html.indexOf(b![0]) + 200), `${kind} ${n}`).toContain(item); });
    }
  });
  it('STORY-050 AC7 and OD-023: the controls are at least 48 and the main ones 56, in the stylesheet, from the Standard tokens, never the Calm 64', () => {
    for (const sel of ['.ec-input', '.ec-select', '.ec-button']) {
      const r = rule(sel); expect(r.length, sel).toBeGreaterThan(0);
      expect(r, sel).toMatch(/min-height\s*:\s*var\(--size-target-main\)/); expect(r, sel).not.toMatch(/target-calm|64px/);
    }
    expect(readFileSync(resolve(import.meta.dirname, '../src/tokens-css.ts'), 'utf8')).toContain('--size-target-main');
    expect(html).toMatch(/class="[^"]*\bec-button\b[^"]*"[^>]*data-testid="ec-save"|data-testid="ec-save"[^>]*class="[^"]*\bec-button\b/);
  });
});

describe('STORY-050 compliance 1: the contact tick', () => {
  it('STORY-050 the tick "I have told them" is a checkbox, unticked for a new contact and ticked when it was given; the question names the contact', () => {
    const open = draw({ card: filled, editing: true, draft: { ...filled, contact: { ...filled.contact, told: false } } });
    expect(open).toMatch(/<input[^>]*type="checkbox"[^>]*data-testid="ec-told"|<input[^>]*data-testid="ec-told"[^>]*type="checkbox"/);
    expect(/<input[^>]*data-testid="ec-told"[^>]*>/.exec(open)![0]).not.toMatch(/\bchecked\b/);
    expect(/<input[^>]*data-testid="ec-told"[^>]*>/.exec(draw({ card: filled, editing: true }))![0]).toMatch(/\bchecked\b/);
    expect(open).toContain('Have you told Asha Synthetic?');
  });
  it('STORY-050 a missing tick is shown at the tick (ec-error-contact, in words, no code), and the label of the contact section is there', () => {
    const html = draw({ editing: true, card: emptyCard(), draft: { ...filled, contact: { ...filled.contact, told: false } }, errors: { contact: 'contact_told_required' } });
    expect(text(html, 'ec-error-contact')!.length).toBeGreaterThan(5); expect(text(html, 'ec-error-contact')).not.toMatch(/contact_told_required|_/);
    expect(html).toContain('Emergency contact (not a user of this app)');
  });
  it('STORY-050 only name, relationship and phone: no input for an email or an address', () => {
    expect(draw({ card: filled, editing: true })).not.toMatch(/type="email"|address|e-?mail/i);
  });
});

describe('STORY-050 edge: errors, offline and failure keep what was typed', () => {
  const draft = { ...filled, contact: { ...filled.contact, phone: '98765 4' } };
  it('STORY-050 EC-3 a phone that is not a number says "Enter a phone number" at the field (ec-error-phone), marks the input invalid and ties them together', () => {
    const html = draw({ editing: true, card: filled, draft, errors: { phone: 'phone_invalid' } });
    expect(text(html, 'ec-error-phone')).toBe('Enter a phone number');
    const input = /<input[^>]*data-testid="ec-input-contact-phone"[^>]*>/.exec(html)![0];
    expect(input).toMatch(/aria-invalid="true"/);
    const by = /aria-describedby="([^"]+)"/.exec(input)?.[1]; expect(by).toBeDefined(); expect(html).toMatch(new RegExp(`id="${by}"[^>]*data-testid="ec-error-phone"|data-testid="ec-error-phone"[^>]*id="${by}"`));
    expect(draw({ editing: true, card: filled })).not.toContain('Enter a phone number');
  });
  it('STORY-050 AC5 a blood group error shows at the select in words', () => {
    const html = draw({ editing: true, card: filled, errors: { bloodGroup: 'blood_group_invalid' } });
    expect(text(html, 'ec-error-blood-group')!.length).toBeGreaterThan(5); expect(text(html, 'ec-error-blood-group')).not.toMatch(/blood_group_invalid|_/);
  });
  it('STORY-050 edge offline: the form says "Needs a connection to save", Save is disabled, and the draft is still on the screen', () => {
    const html = draw({ editing: true, card: filled, draft, online: false });
    expect(text(html, 'ec-offline')).toBe('Needs a connection to save');
    expect(/<button[^>]*data-testid="ec-save"[^>]*>/.exec(html)![0]).toMatch(/\bdisabled\b/);
    expect(html).toContain('value="98765 4"'); expect(html).toContain('value="Asha Synthetic"');
    expect(draw({ editing: true, card: filled, draft })).not.toContain('Needs a connection to save');
  });
  it('STORY-050 edge: a failed save says "We could not save. Try again.", keeps every typed value, and Save works again; nothing about the failure is technical', () => {
    const html = draw({ editing: true, card: filled, draft, status: 'failed' });
    expect(text(html, 'ec-save-failed')).toBe('We could not save. Try again.');
    expect(/<button[^>]*data-testid="ec-save"[^>]*>/.exec(html)![0]).not.toMatch(/\bdisabled\b/);
    for (const v of ['98765 4', 'Asha Synthetic', 'Daughter']) expect(html).toContain(`value="${v}"`);
    expect(html).not.toMatch(/\b(HTTP|409|error:|undefined|null|exception)\b/i);
  });
  it('STORY-050 edge: while saving, Save is disabled and the form says it is busy (no second tap)', () => {
    const html = draw({ editing: true, card: filled, status: 'saving' });
    expect(/<button[^>]*data-testid="ec-save"[^>]*>/.exec(html)![0]).toMatch(/\bdisabled\b/);
    expect(html).toMatch(/aria-busy="true"/);
  });
  it('STORY-050 edge: an editor can leave the form (Cancel), and a viewer who is given editing=true still gets no form', () => {
    expect(text(draw({ editing: true, card: filled }), 'ec-cancel')).toBeTruthy();
    expect(draw({ editing: true, card: filled, canEdit: false })).not.toMatch(/data-testid="ec-form"|<input|<select/);
  });
});
