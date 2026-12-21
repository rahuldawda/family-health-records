// STORY-050 (Android, S5-B2 design review): behaviour of the edit form by events, without a device: submitting the list box (the keyboard's Done) adds to that list and saves nothing;
// Save adds what is typed; the undo line is under its own list. The component function is called directly with a hook runner (helpers/hooks.ts).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyCard, type EmergencyCardInput } from '@fhr/core';
import { createI18n } from '@fhr/i18n';
import { find, render, reset } from './helpers/hooks.ts';

vi.mock('react', async (orig) => (await import('./helpers/hooks.ts')).mockReact(await orig<object>()));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: createI18n({ locale: 'en-IN' }).t }) }));
vi.mock('react-native', () => {
  const part = (name: string) => Object.assign(() => null, { displayName: name });
  return { Pressable: part('Pressable'), Text: part('Text'), TextInput: part('TextInput'), View: part('View'), useColorScheme: () => 'light' };
});
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

type Fn = (e?: unknown) => void;
const calls = { change: [] as EmergencyCardInput[], save: [] as EmergencyCardInput[] };
const draft: EmergencyCardInput = { ...emptyCard(), allergies: ['Penicillin', 'Peanuts'] };
const props = () => ({ card: draft, canEdit: true, editing: true, draft, online: true, status: 'idle' as const, onAdd: () => {}, onEdit: () => {}, onChange: (d: EmergencyCardInput) => calls.change.push(d), onSave: (d: EmergencyCardInput) => calls.save.push(d), onCancel: () => {} });
const draw = () => render(EditEmergencyCard, props());
const on = (tree: unknown, id: string, prop: string) => find(tree, id, 'testID')!.props[prop] as Fn;
const type = (id: string, value: string) => on(draw(), id, 'onChangeText')(value);

beforeEach(() => { reset(); calls.change.length = 0; calls.save.length = 0; });

describe('STORY-050 submitting a list box adds to that list', () => {
  it('STORY-050 onSubmitEditing: the typed allergy is added, the box is cleared, nothing is saved', () => {
    draw(); type('ec-input-allergy', ' Latex ');
    on(draw(), 'ec-input-allergy', 'onSubmitEditing')();
    expect(calls.change.at(-1)?.allergies).toEqual(['Penicillin', 'Peanuts', 'Latex']);
    expect(calls.save).toEqual([]);
    expect(find(draw(), 'ec-input-allergy', 'testID')!.props.value).toBe('');
  });
  it('STORY-050 onSubmitEditing on an empty box adds nothing', () => {
    draw(); on(draw(), 'ec-input-allergy', 'onSubmitEditing')();
    expect(calls.change).toEqual([]);
  });
});

describe('STORY-050 Save adds what was typed first (Android)', () => {
  it('STORY-050 an allergy and a medicine typed and not added are in the card passed to onSave', () => {
    draw(); type('ec-input-allergy', 'Sulfa drugs'); type('ec-input-medicine', 'Inhaler');
    on(draw(), 'ec-save', 'onPress')();
    expect(calls.save).toHaveLength(1);
    expect(calls.save[0]).toMatchObject({ allergies: ['Penicillin', 'Peanuts', 'Sulfa drugs'], medicines: ['Inhaler'] });
  });
  it('STORY-050 a full list keeps the typed text and saves nothing', () => {
    const full = { ...draft, allergies: Array.from({ length: 30 }, (_, n) => `A${n}`) };
    const p = { ...props(), card: full, draft: full };
    render(EditEmergencyCard, p); on(render(EditEmergencyCard, p), 'ec-input-allergy', 'onChangeText')('Latex');
    on(render(EditEmergencyCard, p), 'ec-save', 'onPress')();
    expect(calls.save).toEqual([]);
    expect(find(render(EditEmergencyCard, p), 'ec-input-allergy', 'testID')!.props.value).toBe('Latex');
  });
});

describe('STORY-050 undo sits under its own list (Android)', () => {
  it('STORY-050 after Remove the undo line is under that list only, and Undo puts the item back where it was', () => {
    draw(); on(draw(), 'ec-remove-allergy-0', 'onPress')();
    const after = render(EditEmergencyCard, { ...props(), draft: { ...draft, allergies: ['Peanuts'] } });
    expect(find(after, 'ec-undo-allergy', 'testID')).not.toBeNull();
    expect(find(after, 'ec-undo-condition', 'testID')).toBeNull();
    on(after, 'ec-undo-button-allergy', 'onPress')();
    expect(calls.change.at(-1)?.allergies).toEqual(['Penicillin', 'Peanuts']);
  });
});
