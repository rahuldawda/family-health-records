// STORY-122 AC14 to AC17 on the web ("less text"): what a form still needs is asked for after the press; a sign stands for known words and is spoken in words. Made-up people and values.
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const i18n = vi.hoisted(() => ({ live: false, t: null as unknown as (k: string, o?: unknown) => string }));
vi.mock('react', async (load) => {
  const real = await load<typeof import('react')>(); const { hooks } = await import('./helpers/mini-render.ts');
  const pick = (k: keyof typeof hooks) => (...a: unknown[]) => ((i18n.live ? hooks[k] : real[k]) as (...x: unknown[]) => unknown)(...a);
  return { ...real, ...Object.fromEntries((Object.keys(hooks) as (keyof typeof hooks)[]).map((k) => [k, pick(k)])) };
});
vi.mock('react-i18next', async (load) => { const real = await load<typeof import('react-i18next')>(); return { ...real, useTranslation: (...a: []) => (i18n.live ? { t: i18n.t, i18n: {} } : real.useTranslation(...a)) }; });

const { AboutYouScreen } = await import('../src/AboutYouScreen.tsx');
const { AddPersonScreen } = await import('../src/AddPersonScreen.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { LookChoiceScreen } = await import('../src/LookChoiceScreen.tsx');
const { WhoseButton } = await import('../src/person/PersonSheet.tsx');
const { SignButton } = await import('../src/SignButton.tsx');
const { TransferOwnershipScreen } = await import('../src/TransferOwnershipScreen.tsx');
i18n.t = createI18n({ locale: 'en-IN' }).instance.t as never;

const noop = () => {};
const asked = { focus: [] as string[] };
beforeEach(() => {
  resetRender(); asked.focus = [];
  vi.stubGlobal('document', { title: '', querySelector: (s: string) => ({ focus: () => { asked.focus.push(s); } }), getElementById: () => null, activeElement: null });
});
/** One screen that is pressed and typed in: what is drawn, and the words that ask for something. */
function screen(el: React.ReactElement, reasonId: string) {
  i18n.live = true;
  const draw = () => renderSettled(el);
  const at = async (id: string): Promise<Node> => byTestId(await draw(), id)!;
  return {
    press: async (id: string) => { ((await at(id)).props['onClick'] as (e: unknown) => void)({ preventDefault: noop }); await draw(); },
    type: async (id: string, value: string) => { ((await at(id)).props['onChange'] as (e: unknown) => void)({ target: { value } }); await draw(); },
    at, reason: async () => { const n = byTestId(await draw(), reasonId); return n ? textOf([n]) : null; },
  };
}
const draw = (el: React.ReactElement) => { i18n.live = false; return renderToString(h(I18nextProvider, { i18n: createI18n({ locale: 'en-IN' }).instance }, el)).replace(/<!-- -->/g, ''); };
const words = (html: string) => html.replace(/<[^>]*>/g, '|').replace(/\|+/g, '|').replace(/&#x27;/g, "'");

describe('STORY-122 AC14 a form asks for what is missing after the press, one thing at a time', () => {
  it('STORY-122 AC14 STORY-064 "Add a person": name, then the date, then the relationship; the focus goes to each, and nothing is saved before all three', async () => {
    const saved: unknown[] = [];
    const s = screen(<AddPersonScreen today="2026-12-19" onContinue={(v) => saved.push(v)} onBack={noop} />, 'add-reason');
    expect(await s.reason(), 'nothing is asked before a press').toBeNull();
    expect((await s.at('add-continue')).props['aria-disabled']).toBe(false);
    await s.press('add-continue');
    expect(await s.reason()).toBe('Add a name first'); expect(asked.focus).toEqual(['[id=add-name-input]']);
    expect((await s.at('add-name')).props['aria-describedby'], 'the field is described by the words').toBe('add-reason-text');
    await s.type('add-name', 'Gita');
    expect(await s.reason(), 'the words go when the field is filled, and the next is not asked for yet').toBeNull();
    await s.press('add-continue');
    expect(await s.reason()).toBe('Add a date of birth'); expect(asked.focus.at(-1)).toBe('[id=add-day-input]');
    await s.type('add-day', '8'); await s.press('add-continue');
    expect(asked.focus.at(-1), 'the first empty part of the date').toBe('[id=add-month-input]');
    await s.type('add-month', '8'); await s.type('add-year', '1948'); await s.press('add-continue');
    expect(await s.reason()).toBe('Choose'); expect(asked.focus.at(-1)).toBe('[id=add-relationship-input]');
    expect(saved).toEqual([]);
    await s.type('add-relationship', 'parent'); await s.press('add-continue');
    expect(saved).toEqual([{ full_name: 'Gita', date_of_birth: '1948-08-08', relationship: 'parent' }]);
  });
  it('STORY-122 AC14 STORY-100 "About you": the date, or the name when it was cleared', async () => {
    const saved = vi.fn();
    const s = screen(<AboutYouScreen {...({ initialName: 'Asha', today: '2026-12-19', online: true, onSave: saved, onContinue: saved, onSubmit: saved } as unknown as Parameters<typeof AboutYouScreen>[0])} />, 'about-reason');
    await s.press('about-continue');
    expect(await s.reason()).toBe('Add your date of birth');
    await s.type('about-name', ''); await s.press('about-continue');
    expect(await s.reason()).toBe('Name is needed'); expect(asked.focus.at(-1)).toBe('[id=about-name-input]');
    expect(saved).not.toHaveBeenCalled();
  });
  it('STORY-122 AC14 STORY-072 "Choose a look" and STORY-062 "Transfer ownership": a press with nothing chosen asks for a choice and does not go on', async () => {
    const go = vi.fn();
    const look = screen(<LookChoiceScreen variant="setup" selected={null} onSelect={noop} onSubmit={go} />, 'look-reason');
    expect(await look.reason()).toBeNull(); await look.press('look-submit');
    expect(await look.reason()).toBe('Choose one to continue');
    resetRender();
    const owner = screen(<TransferOwnershipScreen {...({ candidates: [{ id: 'c', name: 'Carol', role: 'caregiver' }], onSelect: noop, onTransfer: go, onConfirm: go, onCancel: noop } as unknown as Parameters<typeof TransferOwnershipScreen>[0])} />, 'transfer-reason');
    expect(await owner.reason()).toBeNull(); await owner.press('transfer-cta');
    expect(await owner.reason()).toBe('Choose a person first');
    expect(go).not.toHaveBeenCalled(); expect(asked.focus).toHaveLength(2);
  });
});

describe('STORY-122 AC15 a sign stands for known words, and is spoken in words', () => {
  it('STORY-122 AC15 the picture buttons: a sign with its words as name and tooltip; in Calm the words stand on the button', () => {
    const button = (calm: boolean) => draw(<SignButton sign="bigger" name="Bigger" calm={calm} className="btn" testId="b" onPress={noop} />);
    expect(words(button(false))).not.toContain('Bigger'); expect(button(false)).toContain('aria-label="Bigger"'); expect(button(false)).toContain('title="Bigger"');
    expect(words(button(true))).toContain('Bigger');
  });
});

describe('STORY-122 AC16 the person button', () => {
  it('STORY-122 AC16 every word on it is part of its spoken name (WCAG 2.5.3): the initials are a picture', () => {
    const html = draw(<WhoseButton name="Olive Owner" isYou everyone={false} expanded={false} onOpen={noop} />);
    const seen = html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    expect(seen).toBe('Olive Owner (you)'); expect(html).toContain(`aria-label="Showing: ${seen}"`); expect(html).toContain('data-initials="OO"');
  });
});

describe('STORY-122 AC16 the emergency contact has one heading, and a missing part leaves no gap', () => {
  const NONE = { name: '', relationship: '', phone: '', told: true };
  const card = (contact: Record<string, unknown>) => draw(<EmergencyCardView {...({ name: 'Asha', age: 41, look: 'standard', card: { bloodGroup: 'O+', allergies: ['Dust'], conditions: ['None'], medicines: ['None'], contact: { ...NONE, ...contact } }, updatedAt: '2026-12-19T08:30:00.000Z', status: 'online', canEdit: false, onEdit: noop, onRetry: noop, onBack: noop } as unknown as Parameters<typeof EmergencyCardView>[0])} />);
  const seen = (html: string) => words(html.replace(/<span class="visually-hidden">[^<]*<\/span>/g, '')).replace(/^.*Emergency contact\|/, '');
  it('STORY-122 AC16 the name, the relationship and the number, which is a link to call; their labels are only spoken', () => {
    const all = card({ name: 'Ravi', relationship: 'Son', phone: '+91 98765 43210' });
    expect(seen(all)).toMatch(/^Ravi\|Son\|\+91 98765 43210\|/); expect(seen(all)).not.toMatch(/Name|Relationship|Phone/);
    expect(words(all)).toMatch(/Name \|Ravi\|Relationship \|Son\|Phone \|\+91/); expect(all).toMatch(/<a [^>]*data-testid="ec-contact-phone"[^>]*href="tel:/);
  });
  it('STORY-122 AC16 a part that is missing says what is missing, with its label', () => {
    expect(seen(card({ name: 'Ravi', phone: '+91 98765 43210' }))).toMatch(/^Ravi\|Relationship\|Not recorded\|\+91/);
    expect(seen(card({ relationship: 'Son', phone: '+91 98765 43210' }))).toMatch(/^Son\|Name\|Not recorded\|\+91/);
    expect(seen(card({ name: 'Ravi', relationship: 'Son' }))).toMatch(/^Ravi\|Son\|Phone\|Not recorded/);
  });
});
