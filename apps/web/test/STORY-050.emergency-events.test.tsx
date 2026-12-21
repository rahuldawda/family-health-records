// STORY-050 (web, S5-B2 design review): behaviour of the edit form by events, without a DOM: Enter in a list box adds and does not save; Save adds what is typed; Remove puts focus on a named control.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyCard, type EmergencyCardInput } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { fakeRoot, find, render, reset } from './helpers/hooks.ts';

vi.mock('react', async (orig) => (await import('./helpers/hooks.ts')).mockReact(await orig<object>()));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: createI18n({ locale: 'en-IN' }).t }) }));
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

type Fn = (e: unknown) => void;
const calls = { change: [] as EmergencyCardInput[], save: [] as EmergencyCardInput[] };
const draft: EmergencyCardInput = { ...emptyCard(), allergies: ['Penicillin', 'Peanuts'] };
const props = () => ({ card: draft, canEdit: true, editing: true, draft, online: true, status: 'idle' as const, onAdd: () => {}, onEdit: () => {}, onChange: (d: EmergencyCardInput) => calls.change.push(d), onSave: (d: EmergencyCardInput) => calls.save.push(d), onCancel: () => {} });
const draw = () => render(EditEmergencyCard, props());
const on = (tree: unknown, id: string, prop: string) => find(tree, id)!.props[prop] as Fn;
const type = (id: string, value: string) => { on(draw(), id, 'onChange')({ target: { value } }); };

beforeEach(() => { reset(); calls.change.length = 0; calls.save.length = 0; });

describe('STORY-050 Enter in a list box adds to that list and does not save', () => {
  it('STORY-050 Enter: the typed allergy is added to the end of its list, the key is not passed on, the box is cleared and nothing is saved', () => {
    draw(); type('ec-input-allergy', '  Latex ');
    let prevented = false;
    on(draw(), 'ec-input-allergy', 'onKeyDown')({ key: 'Enter', preventDefault: () => { prevented = true; } });
    expect(prevented).toBe(true);
    expect(calls.change.at(-1)?.allergies).toEqual(['Penicillin', 'Peanuts', 'Latex']);
    expect(calls.save).toEqual([]);
    expect(find(draw(), 'ec-input-allergy')!.props.value).toBe('');
  });
  it('STORY-050 Enter on an empty box adds nothing; another key does nothing', () => {
    draw();
    on(draw(), 'ec-input-allergy', 'onKeyDown')({ key: 'Enter', preventDefault: () => {} });
    type('ec-input-condition', 'Asthma');
    on(draw(), 'ec-input-condition', 'onKeyDown')({ key: 'a', preventDefault: () => {} });
    expect(calls.change).toEqual([]);
  });
});

describe('STORY-050 Save adds what was typed first', () => {
  it('STORY-050 an allergy typed and not added, and a medicine too, are in the card passed to onSave', () => {
    draw(); type('ec-input-allergy', 'Sulfa drugs'); type('ec-input-medicine', 'Inhaler');
    on(draw(), 'ec-form', 'onSubmit')({ preventDefault: () => {} });
    expect(calls.save).toHaveLength(1);
    expect(calls.save[0]).toMatchObject({ allergies: ['Penicillin', 'Peanuts', 'Sulfa drugs'], medicines: ['Inhaler'] });
  });
  it('STORY-050 offline: Save does nothing, even when asked', () => {
    draw(); type('ec-input-allergy', 'Latex');
    const tree = render(EditEmergencyCard, { ...props(), online: false });
    on(tree, 'ec-form', 'onSubmit')({ preventDefault: () => {} });
    expect(calls.save).toEqual([]);
  });
  it('STORY-050 a full list keeps the typed text, says why and saves nothing', () => {
    const full = { ...draft, allergies: Array.from({ length: 30 }, (_, n) => `A${n}`) };
    const p = { ...props(), card: full, draft: full };
    render(EditEmergencyCard, p); on(render(EditEmergencyCard, p), 'ec-input-allergy', 'onChange')({ target: { value: 'Latex' } });
    on(render(EditEmergencyCard, p), 'ec-form', 'onSubmit')({ preventDefault: () => {} });
    expect(calls.save).toEqual([]);
    expect(find(render(EditEmergencyCard, p), 'ec-input-allergy')!.props.value).toBe('Latex');
    expect(find(render(EditEmergencyCard, p), 'ec-full-allergy')).not.toBeNull();
  });
});

describe('STORY-050 Remove moves focus to a named control, never the page', () => {
  it('STORY-050 removing the second item focuses the first item\'s Remove button; removing the only item focuses the list\'s box', () => {
    draw();
    on(draw(), 'ec-remove-allergy-1', 'onClick')({});
    draw();
    expect(fakeRoot.focused).toEqual(['[data-testid="ec-remove-allergy-0"]']);
    expect(calls.change.at(-1)?.allergies).toEqual(['Penicillin']);
    reset();
    const one = { ...draft, allergies: ['Penicillin'] };
    const p = { ...props(), card: one, draft: one };
    render(EditEmergencyCard, p); on(render(EditEmergencyCard, p), 'ec-remove-allergy-0', 'onClick')({});
    render(EditEmergencyCard, p);
    expect(fakeRoot.focused).toEqual(['[data-testid="ec-input-allergy"]']);
  });
  it('STORY-050 the undo line appears under the same list, and Undo puts the item back where it was and focuses its Remove button', () => {
    draw(); on(draw(), 'ec-remove-allergy-0', 'onClick')({});
    const after = render(EditEmergencyCard, { ...props(), draft: { ...draft, allergies: ['Peanuts'] } });
    expect(find(after, 'ec-undo-allergy')).not.toBeNull();
    expect(find(after, 'ec-undo-condition')).toBeNull();
    fakeRoot.focused.length = 0;
    on(after, 'ec-undo-button-allergy', 'onClick')({});
    expect(calls.change.at(-1)?.allergies).toEqual(['Penicillin', 'Peanuts']);
    render(EditEmergencyCard, props());
    expect(fakeRoot.focused).toEqual(['[data-testid="ec-remove-allergy-0"]']);
  });
});
