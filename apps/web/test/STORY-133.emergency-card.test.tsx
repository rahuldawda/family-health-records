// STORY-133 (web): the emergency card in the new look. Drawn to text; its shape and room are measured in the browser. Made-up people.
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { EmergencyCardView, type EmergencyCardViewProps } from '../src/emergency/EmergencyCardView.tsx';

const i18n = createI18n({ locale: 'en-IN' });
const card = { bloodGroup: 'AB-' as const, allergies: ['Penicillin', 'Sulfa drugs'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg'], contact: { name: 'Asha Synthetic', relationship: 'daughter', phone: '+91 90000 00000', told: true } };
const draw = (o: Partial<EmergencyCardViewProps> = {}) => renderToStaticMarkup(<I18nextProvider i18n={i18n.instance}><EmergencyCardView name="Ravi Synthetic" age={72} born="1952-05-02" look="standard" laptop entry="direct" card={card} updatedAt="2026-12-12T08:30:00.000Z" status="online" canEdit={false} {...o} /></I18nextProvider>);
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const at = (html: string, id: string) => html.indexOf(`data-testid="${id}"`);

describe('STORY-133 the emergency card in the new look (web)', () => {
  it('STORY-133 AC9 in this order: name, birth date, blood group, allergies, contact with the number, conditions, medicines, the date', () => {
    const html = draw();
    const order = ['ec-title', 'ec-born', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-contact-name', 'ec-call', 'ec-conditions', 'ec-medicines', 'ec-last-updated', 'disclaimer-footer'].map((id) => at(html, id));
    expect(order.every((i) => i > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(text(html)).toContain('Ravi Synthetic Born 2 May 1952 Blood group AB AB negative Allergies Penicillin Sulfa drugs Emergency contact Asha Synthetic, daughter +91 90000 00000 Conditions Type 2 diabetes');
    expect(text(html)).toContain('Updated 12 Dec 2026');
  });
  it('STORY-133 AC9 the blood group is drawn with a real minus for the eye and said once in words', () => {
    const html = draw();
    expect(html).toMatch(/<p class="ec-blood ec-blood--ab" aria-hidden="true">AB<svg/);
    expect(html).toMatch(/ec-blood-group">AB negative</);
    expect(draw({ card: { ...card, bloodGroup: 'O+' } })).toMatch(/ec-blood-group">O positive</);
    expect(draw({ card: { ...card, bloodGroup: 'Unknown' } })).toMatch(/ec-blood-group">Unknown</);
    expect(draw({ card: { ...card, bloodGroup: null } })).toMatch(/ec-blood-group">Not recorded</);
  });
  it('STORY-133 AC10 a card with more words than fit is the long one, and every entry is there; from three on the heading counts', () => {
    const allergies = ['Penicillin', 'Sulfa drugs', 'Aspirin', 'Peanuts', 'Latex gloves', 'Cefixime', 'Iodine contrast, used for a CT scan', 'Ibuprofen and other painkillers of the same kind'];
    const html = draw({ card: { ...card, allergies } });
    expect(html).toContain('data-shape="long"');
    for (const a of allergies) expect(html).toContain(a);
    expect(text(html)).toContain('Allergies, 8');
    expect(draw()).toContain('data-shape="wide"');
  });
  it('STORY-133 AC9 the number is a call link on a laptop; on a phone it is text and "Call" stands at the end', () => {
    expect(draw()).toMatch(/<a href="tel:\+919000000000" data-testid="ec-call" aria-label="Call Asha Synthetic, daughter, \+91 90000 00000">/);
    const phone = draw({ laptop: false });
    expect(phone.match(/data-testid="ec-call"/g)).toHaveLength(1);
    expect(at(phone, 'ec-call')).toBeGreaterThan(at(phone, 'ec-medicines'));
    expect(draw({ card: { ...card, contact: { ...card.contact, phone: '' } } })).not.toContain('ec-call');
  });
  it('STORY-133 AC11 no card, a card that could not be read, and offline: said in words, with no empty card drawn', () => {
    for (const o of [{ card: null, canEdit: true }, { card: null, status: 'failed' as const }, { card, status: 'offline' as const }]) { const html = draw(o); expect(html).not.toContain('ec-object'); expect(html).not.toContain('Penicillin'); }
    expect(draw({ card: null, canEdit: true })).toContain('data-testid="ec-add"');
    expect(draw({ card: null, canEdit: false })).not.toContain('data-testid="ec-add"');
  });
  it('STORY-133 AC30 Calm has the same card: name, blood group drawn and in words, allergies and the contact on it, then "Call", conditions, medicines and the date; no edit', () => {
    const html = draw({ look: 'calm', laptop: false, canEdit: true });
    expect(html).toContain('ec-object--calm'); expect(html).not.toContain('ec-edit'); expect(html).toContain('ec-blood');
    const order = ['ec-title', 'ec-born', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-contact-name', 'ec-contact-phone', 'ec-call', 'ec-conditions', 'ec-medicines', 'ec-last-updated'].map((id) => at(html, id));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });
});
