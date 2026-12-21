// STORY-050 compliance 1 (web, S5-B2): the C7 lines under the contact in the form, and the read-only card never shows the form's notes. Wording is the compliance-reviewer's to confirm (docs/compliance/EMERGENCY_CONTACT.md section 2).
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
  it('STORY-050 C7 the form says everyone in the family can see the contact and that the contact can ask for removal', () => {
    const html = render(<EditEmergencyCard {...props} editing />);
    expect(html).toContain('Everyone in your family can see this contact, as they see the rest of your card.');
    expect(html).toMatch(/They can ask us to remove their number/);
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
    expect(/<button[^>]*data-testid="ec-add-allergy"[^>]*>/.exec(full)![0]).toMatch(/\bdisabled\b/);
    const room = render(<EditEmergencyCard {...props} editing draft={{ ...emptyCard(), allergies: many.slice(1) }} />);
    expect(room).not.toContain('You can add up to 30');
    expect(/<button[^>]*data-testid="ec-add-allergy"[^>]*>/.exec(room)![0]).not.toMatch(/\bdisabled\b/);
  });
});
