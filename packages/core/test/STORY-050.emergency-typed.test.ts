// STORY-050 (S5-B2, design review): text typed in a list box and not yet added is never lost on Save, and Enter in a box means "Add" for that list.
import { describe, expect, it } from 'vitest';
import { LIST_MAX_ITEMS, addTyped, emptyCard, foldTyped } from '../src/index.ts';

const card = { ...emptyCard(), allergies: ['Penicillin'] };
const none = { allergies: '', conditions: '', medicines: '' };

describe('STORY-050 Enter in a list box adds to that list', () => {
  it('STORY-050 add: trimmed text goes to the end of its list and nothing else changes; the input is untouched', () => {
    const r = addTyped(card, 'allergies', '  Peanuts ');
    expect(r).toMatchObject({ added: true, full: false });
    expect(r.draft.allergies).toEqual(['Penicillin', 'Peanuts']);
    expect(r.draft.conditions).toEqual([]);
    expect(card.allergies).toEqual(['Penicillin']);
  });
  it('STORY-050 add: empty or blank text adds nothing', () => {
    expect(addTyped(card, 'allergies', '   ')).toMatchObject({ added: false, full: false });
  });
  it('STORY-050 add: a list of 30 is full; the text is not added and the answer says full', () => {
    const full = { ...card, allergies: Array.from({ length: LIST_MAX_ITEMS }, (_, n) => `A${n}`) };
    expect(addTyped(full, 'allergies', 'One more')).toMatchObject({ added: false, full: true });
  });
});

describe('STORY-050 Save adds what was typed first', () => {
  it('STORY-050 an allergy typed but not added is in the card that is saved, with the earlier ones, and so are a condition and a medicine', () => {
    const r = foldTyped(card, { allergies: 'Sulfa drugs', conditions: 'Asthma', medicines: ' Inhaler ' });
    expect(r.draft).toMatchObject({ allergies: ['Penicillin', 'Sulfa drugs'], conditions: ['Asthma'], medicines: ['Inhaler'] });
    expect(r.left).toEqual(none);
    expect(r.stuck).toEqual([]);
  });
  it('STORY-050 nothing typed: the card is the draft as it was', () => {
    expect(foldTyped(card, none).draft).toEqual(card);
  });
  it('STORY-050 a full list keeps the typed text in its box and reports it, so the screen can stop the save and say why; the other lists still fold in', () => {
    const full = { ...card, allergies: Array.from({ length: LIST_MAX_ITEMS }, (_, n) => `A${n}`) };
    const r = foldTyped(full, { allergies: 'Latex', conditions: 'Asthma', medicines: '' });
    expect(r.stuck).toEqual(['allergies']);
    expect(r.left.allergies).toBe('Latex');
    expect(r.draft.allergies).toHaveLength(LIST_MAX_ITEMS);
    expect(r.draft.conditions).toEqual(['Asthma']);
  });
});
