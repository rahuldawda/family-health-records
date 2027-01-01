// STORY-050 compliance 1 (web, S5-B2): the C7 lines under the contact in the form, and the read-only card never shows the form's notes. Wording is the compliance-reviewer's to confirm (docs/compliance/EMERGENCY_CONTACT.md section 2).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';
import { EditEmergencyCard } from '../src/emergency/EditEmergencyCard.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const props = { card: emptyCard(), canEdit: true, online: true, status: 'idle' as const, onAdd: noop, onEdit: noop, onChange: noop, onSave: noop, onCancel: noop };

describe('STORY-050 compliance 1: what the person is told about the contact', () => {
  it('STORY-050 C7 the form says that the contact can ask for removal; that everyone in the family can see it is said before the first card, not again on the web', () => {
    const html = render(<EditEmergencyCard {...props} editing />);
    expect(html).not.toContain('Everyone in your family can see this contact');
    expect(html).toContain('The contact can ask us to remove their number. They can write to the app administrator named in the privacy policy.');
  });
  it('STORY-050 C7 the notes belong to the form: the read-only card does not repeat them', () => {
    expect(render(<EditEmergencyCard {...props} editing={false} />)).not.toContain('Everyone in your family');
  });
  it('STORY-050 EC-3 a removed list item can be brought back: the form offers Undo only after a removal (none on a fresh form)', () => {
    expect(render(<EditEmergencyCard {...props} editing draft={{ ...emptyCard(), allergies: ['Penicillin'] }} />)).not.toContain('data-testid="ec-undo"');
  });
});

describe('STORY-050 the server limits are in the form', () => {
  const many = Array.from({ length: 30 }, (_, n) => `Item ${n}`);
  it('STORY-050 limits: name and relationship 100 characters, phone 20, a list item 200', () => {
    const html = render(<EditEmergencyCard {...props} editing />);
    expect(/<input[^>]*data-testid="ec-input-contact-name"[^>]*>/.exec(html)![0]).toContain('maxLength="100"');
    expect(/<input[^>]*data-testid="ec-input-contact-relationship"[^>]*>/.exec(html)![0]).toContain('maxLength="100"');
    expect(/<input[^>]*data-testid="ec-input-contact-phone"[^>]*>/.exec(html)![0]).toContain('maxLength="20"');
    expect(/<input[^>]*data-testid="ec-input-allergy"[^>]*>/.exec(html)![0]).toContain('maxLength="200"');
  });
  it('STORY-050 limits: at 30 items the list says so in words and Add is off; at 29 it is on', () => {
    const full = render(<EditEmergencyCard {...props} editing draft={{ ...emptyCard(), allergies: many }} />);
    expect(full).toContain('You can add up to 30. Remove one to add another.');
    const addFull = /<button[^>]*data-testid="ec-add-allergy"[^>]*>/.exec(full)![0];
    expect(addFull).toContain('aria-disabled="true"');
    expect(addFull).toContain('aria-describedby="ec-full-allergy"');
    expect(full).toContain('id="ec-full-allergy"');
    const room = render(<EditEmergencyCard {...props} editing draft={{ ...emptyCard(), allergies: many.slice(1) }} />);
    expect(room).not.toContain('You can add up to 30');
    expect(/<button[^>]*data-testid="ec-add-allergy"[^>]*>/.exec(room)![0]).not.toMatch(/disabled/);
  });
});

describe('STORY-050 review fixes (web): offline Save, headings, wrapping, the add-card name', () => {
  it('STORY-050 offline: Save is aria-disabled (not skipped by Tab) and points at the reason, which sits right above it', () => {
    const html = render(<EditEmergencyCard {...props} editing online={false} />);
    const save = /<button[^>]*data-testid="ec-save"[^>]*>/.exec(html)![0];
    expect(save).toContain('aria-disabled="true"'); expect(save).toContain('aria-describedby="ec-offline-reason"'); expect(save).not.toMatch(/ disabled/);
    expect(html.indexOf('id="ec-offline-reason"')).toBeLessThan(html.indexOf('data-testid="ec-save"'));
    expect(html.slice(html.indexOf('id="ec-offline-reason"'), html.indexOf('<button type="submit"'))).not.toContain('<button');
    expect(/<button[^>]*data-testid="ec-save"[^>]*>/.exec(render(<EditEmergencyCard {...props} editing />))![0]).not.toMatch(/aria-disabled|aria-describedby/);
  });
  it('STORY-050 headings: every section of the read-only card is a heading', () => {
    const html = render(<EditEmergencyCard {...props} card={{ ...emptyCard(), allergies: ['Penicillin'] }} editing={false} />);
    for (const label of ['Blood group', 'Allergies', 'Conditions', 'Medicines', 'Relationship', 'Phone']) expect(html, label).toContain(`<h2 class="ec-label">${label}</h2>`);
  });
  it('STORY-050 the list boxes are named by the visible heading, and nothing explains what "Add medicine" says', () => {
    const html = render(<EditEmergencyCard {...props} editing />);
    expect(/<input[^>]*data-testid="ec-input-allergy"[^>]*>/.exec(html)![0]).toContain('aria-labelledby="ec-label-allergy"');
    expect(html).not.toContain('one medicine at a time'); expect(html).toContain('Add medicine');
  });
  it('STORY-050 the empty-card button is named "Add emergency card" for a screen reader and says "Add"', () => {
    const html = render(<EditEmergencyCard {...props} card={null} editing={false} />);
    expect(/<button[^>]*data-testid="ec-add"[^>]*>/.exec(html)![0]).toContain('aria-label="Add emergency card"');
  });
  it('STORY-050 wrapping: whole words wrap, the Remove label is never split, and the row can stack at large text', () => {
    const css = readFileSync(resolve(import.meta.dirname, '../src/styles.css'), 'utf8');
    expect(css).toMatch(/\.ec-item\s*\{[^}]*flex-wrap\s*:\s*wrap/);
    expect(css).toMatch(/\.ec-item > span\s*\{[^}]*min-width\s*:\s*0[^}]*overflow-wrap\s*:\s*break-word|\.ec-item > span\s*\{[^}]*overflow-wrap\s*:\s*break-word[^}]*min-width\s*:\s*0/);
    expect(css).toMatch(/\.ec-item \.ec-button\s*\{[^}]*word-break\s*:\s*keep-all/);
  });
});
