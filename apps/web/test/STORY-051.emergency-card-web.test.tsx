// STORY-051 AC4, AC5, STORY-073 AC5 and security R7, R8 (web, S5-B3): the Home entry, "Whose card?" and the card on the web. The web is online only: nothing is kept (R8) and a reload offline says so.
// Components (design: docs/design/reviews/s5-b3-emergency-offline.md, docs/design/web/emergency-card.md; copy from packages/i18n/locales/en/emergency.json):
//   apps/web/src/home/EmergencySlot.tsx: EmergencySlot({ look?, onOpen? }): nothing without onOpen; a <button data-testid="home-emergency" class="ec-home"> with emergency.whoseTitle otherwise
//   apps/web/src/emergency/WhoseCard.tsx: WhoseCard({ rows (planEmergencyEntry), look, onOpen(profileId) }): <h1 data-testid="ec-whose-title">, <ul data-testid="ec-whose">, one <li><a data-testid="ec-person-<id>" href=...> per row
//        (own first; the name, "(you)" from family.list.you, the age from family.list.age); no row is ever "Available when online" on the web
//   apps/web/src/emergency/EmergencyCardView.tsx: EmergencyCardView({ name, age, look, entry, card, updatedAt, status: 'online' | 'loading' | 'failed' | 'offline', canEdit, ownerName? }): root data-testid="ec-card" with data-entry,
//        h1 ec-title, ec-last-updated, the S5-B2 read-only body, then the contact block with the phone as selectable TEXT (ec-contact-phone) and "Call <name>" as <a data-testid="ec-call" href="tel:..."> (callUrl),
//        no Call link without a phone. status 'offline': only <p data-testid="ec-offline-web"> with w.emergency.offline, no card text at all.
// Styles: .ec-call and .ec-home use min-height var(--size-target-main), and the Calm variants (.ec-call--calm, .ec-home--calm) var(--size-target-calm). Contract: docs/testing/s5/S5-B3.md. Synthetic people only.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { EmergencySlot } from '../src/home/EmergencySlot.tsx';
import { WhoseCard } from '../src/emergency/WhoseCard.tsx';
import { EmergencyCardView } from '../src/emergency/EmergencyCardView.tsx';

const read = (rel: string) => readFileSync(resolve(import.meta.dirname, rel), 'utf8');
const cat = (JSON.parse(read('../../../packages/i18n/locales/en/emergency.json')) as { emergency: Record<string, string> });
const fam = (JSON.parse(read('../../../packages/i18n/locales/en/family.json')) as { family: { list: { you: string; age: string } } }).family.list;
const fmt = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v[k]));
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const text = (html: string, id: string) => { const m = new RegExp(`data-testid="${id}"[^>]*>([\\s\\S]*?)</(?:div|p|section|span|ul|dl|li|button|a|h1)>`).exec(html); return m ? m[1]!.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() : null; };
const tag = (html: string, id: string) => new RegExp(`<[a-z0-9]+\\b[^>]*data-testid="${id}"[^>]*>`).exec(html)?.[0] ?? null;
const css = read('../src/styles.css');
const rule = (sel: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^}]*)\}/g)].filter((m) => m[1]!.split(',').some((x) => x.trim() === sel)).map((m) => m[2]).join(' ');
const card = { bloodGroup: 'O+', allergies: ['Penicillin', 'Peanuts'], conditions: ['Type 2 diabetes'], medicines: ['Metformin 500 mg morning'], contact: { name: 'Asha Synthetic', relationship: 'Daughter', phone: '+91 98765 43210', told: true } };
const view = (o: Record<string, unknown> = {}) => render(<EmergencyCardView name="Ravi Synthetic" age={72} look="standard" entry="list" card={card as never} updatedAt="2026-12-19T08:30:00.000Z" status="online" canEdit={false} {...o} />);

describe('STORY-073 AC5 the Home entry on the web', () => {
  it('STORY-073 AC5 nothing without a handler (the Home seam), a "Emergency card" button with one, in Standard and Calm', () => {
    expect(render(<EmergencySlot />)).toBe('');
    for (const look of ['standard', 'calm'] as const) { const html = render(<EmergencySlot look={look} onOpen={noop} />); expect(text(html, 'home-emergency')).toBe(cat.emergency.whoseTitle); expect(tag(html, 'home-emergency')).toMatch(/<button\b/); }
  });
  it('STORY-051 OD-023 the Home button and the Call link are 56 in Standard and 64 in Calm, from the tokens', () => {
    for (const [sel, token] of [['.ec-home', 'target-main'], ['.ec-call', 'target-main'], ['.ec-home--calm', 'target-calm'], ['.ec-call--calm', 'target-calm']] as const) expect(rule(sel), sel).toMatch(new RegExp(`min-height\\s*:\\s*var\\(--size-${token}\\)`));
    expect(tag(render(<EmergencySlot look="calm" onOpen={noop} />), 'home-emergency')).toMatch(/ec-home--calm/);
  });
});

describe('STORY-051 AC5 two clicks: the list, then the card', () => {
  const rows = [{ profileId: 'p-asha', name: 'Asha Synthetic', age: 72, isYou: true, available: true }, { profileId: 'p-ravi', name: 'Ravi Synthetic', age: 45, isYou: false, available: true }];
  const html = render(<WhoseCard rows={rows} look="standard" onOpen={noop} />);
  it('STORY-051 AC5 a heading, a list, a link per person, own first with "(you)" and the age, no "Available when online" anywhere', () => {
    expect(text(html, 'ec-whose-title')).toBe(cat.emergency.whoseTitle); expect(tag(html, 'ec-whose')).not.toBeNull();
    expect(html.indexOf('ec-person-p-asha')).toBeLessThan(html.indexOf('ec-person-p-ravi'));
    for (const id of ['p-asha', 'p-ravi']) expect(tag(html, `ec-person-${id}`)).toMatch(/<a\b[^>]*href="[^"]*"/);
    expect(text(html, 'ec-person-p-asha')).toContain(fam.you); expect(html).toContain(fmt(fam.age, { age: 45 })); expect(html).not.toContain('ec-person-p-ravi-offline'); expect(html).not.toContain('Available when online');
  });
  it('STORY-051 AC5 the card says how it was reached: data-entry direct or list; Back from a direct card is Home\'s business, the card itself shows no list', () => {
    expect(tag(view({ entry: 'direct' }), 'ec-card')).toMatch(/data-entry="direct"/); expect(tag(view({ entry: 'list' }), 'ec-card')).toMatch(/data-entry="list"/);
  });
});

describe('STORY-051 AC4 the card on the web', () => {
  it('STORY-051 AC4 STORY-133 AC9 name as the heading, then blood group, allergies, contact, conditions, medicines and "Updated <date>", in that DOM order, then the disclaimer', () => {
    const html = view(); const at = (id: string) => html.indexOf(`data-testid="${id}"`);
    const order = ['ec-title', 'ec-blood-group', 'ec-allergies', 'ec-contact', 'ec-contact-phone', 'ec-conditions', 'ec-medicines', 'ec-last-updated', 'disclaimer-footer'].map(at); expect(order.every((i) => i > -1)).toBe(true); expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(text(html, 'ec-title')).toBe('Ravi Synthetic'); expect(tag(html, 'ec-title')).toMatch(/^<h2\b/); expect(text(html, 'ec-page-title')).toBe(cat.emergency.whoseTitle); expect(text(html, 'ec-last-updated')).toBe('Updated 19 Dec 2026');
    expect(text(html, 'ec-blood-group')).toBe('O positive'); // said in words; the drawn sign is for the eye
    // on a laptop the number itself is the way to call, on a phone a button that stays at the end of the window
    const wide = view({ laptop: true }); expect(tag(wide, 'ec-call')).toMatch(/^<a\b/); expect(wide.indexOf('data-testid="ec-call"')).toBeLessThan(wide.indexOf('data-testid="ec-conditions"')); expect(tag(html, 'ec-call')).toMatch(/^<a\b/);
  });
  it('STORY-051 AC4 "Call <name>" is a tel: link of digits and plus only, named with the relationship; the number is selectable text next to it', () => {
    const html = view(); const a = tag(html, 'ec-call')!; expect(a).toMatch(/^<a\b/); expect(a).toContain('href="tel:+919876543210"'); expect(text(html, 'ec-call')).toBe(fmt(cat.emergency.call!, { name: 'Asha Synthetic' }));
    expect(a).toContain(`aria-label="${fmt(cat.emergency.callLabel!, { name: 'Asha Synthetic', relationship: 'Daughter' })}"`); expect(text(html, 'ec-contact-phone')).toContain('+91 98765 43210');
    expect(view({ card: { ...card, contact: { ...card.contact, phone: '12;javascript:x' } } })).toContain('href="tel:12"');
  });
  it('STORY-051 AC4 no phone, no Call link; no card, "No emergency card yet" and no link', () => {
    expect(tag(view({ card: { ...card, contact: { ...card.contact, phone: '' } } }), 'ec-call')).toBeNull(); const e = view({ card: null }); expect(text(e, 'ec-empty')).toBe(cat.emergency.empty); expect(tag(e, 'ec-call')).toBeNull();
  });
  it('STORY-051 edge: no edit control for a viewer; "Edit" for an editor, spoken "Edit card"', () => {
    expect(tag(view({ canEdit: false }), 'ec-edit')).toBeNull(); const e = view({ canEdit: true }); expect(tag(e, 'ec-edit')).toContain(`aria-label="${cat.emergency.edit}"`); expect(e).toMatch(new RegExp(`data-testid="ec-edit"[^>]*>(?:<svg[\\s\\S]*?</svg>)?(?:<[^>]+>)*${cat.emergency.editShort}<`));
  });
  it('STORY-051 AC5 offline the web says so and shows no card text at all; it never says "saved on your phone"', () => {
    const html = view({ status: 'offline' }); expect(cat.emergency.webOffline, 'w.emergency.offline is the key emergency.webOffline').toBeTruthy(); expect(text(html, 'ec-offline-web')).toBe(cat.emergency.webOffline);
    expect(html).not.toMatch(/Penicillin|98765|O\+|Asha Synthetic|ec-call/); expect(html).not.toContain('ec-offline-saved'); expect(html).not.toContain('ec-not-saved');
  });
  it('STORY-051 R8 the web code has no storage of the card: no localStorage, sessionStorage, indexedDB, caches or service worker in apps/web/src/emergency', () => {
    for (const f of ['EmergencyCardView.tsx', 'WhoseCard.tsx']) expect(read(`../src/emergency/${f}`), f).not.toMatch(/localStorage|sessionStorage|indexedDB|caches\.|serviceWorker|navigator\.storage/);
  });
});
