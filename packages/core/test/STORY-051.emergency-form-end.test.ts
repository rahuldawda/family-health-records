// STORY-051 (EMERGENCY-FORM-END): why a Save stopped, and what Cancel and "Delete what I typed" can give back. Synthetic data only.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmergencyDrafts, emergencyDrafts as d, emptyCard, whySaveStopped } from '../src/index.ts';

const card = (allergy: string) => ({ ...emptyCard(), allergies: [allergy] });
const K = 'acct:person';
const V1 = '2026-01-01T00:00:01Z';
const V2 = '2026-01-01T00:00:02Z';
const typed = (allergy = 'Typed') => { d.open(K, card('Old'), V1); d.update(K, { draft: card(allergy) }); };

beforeEach(() => clearEmergencyDrafts());

describe('STORY-051 why a Save stopped: the first problem in form order', () => {
  const all = { bloodGroup: 'x', phone: 'x', contact: 'x' } as never;
  it('STORY-051 blood group, then a list box, then the phone, then "I have told them"', () => {
    expect(whySaveStopped('medicines', all, 'idle')).toBe('bloodGroup');
    expect(whySaveStopped('medicines', { phone: 'x', contact: 'x' } as never, 'idle')).toBe('medicines');
    expect(whySaveStopped(null, { phone: 'x', contact: 'x' } as never, 'idle')).toBe('phone');
    expect(whySaveStopped(null, { contact: 'x' } as never, 'idle')).toBe('contact');
  });
  it('STORY-051 no answer or a failure: the message; nothing wrong: nothing', () => {
    expect(whySaveStopped(null, undefined, 'failed')).toBe('failed');
    expect(whySaveStopped(null, undefined, 'unsure')).toBe('unsure');
    expect(whySaveStopped(null, undefined, 'idle')).toBeNull();
    expect(whySaveStopped(null, undefined, 'saving')).toBeNull();
  });
});

describe('STORY-051 Undo after Cancel', () => {
  it('STORY-051 typed: the draft goes at once and Undo brings all of it back', () => {
    typed();
    d.update(K, { typing: { allergies: 'half', conditions: '', medicines: '' } });
    d.cancel(K);
    expect(d.get(K)).toBeUndefined();
    expect(d.undoable(K)).toBe('cancel');
    d.undo(K, { card: card('Old'), since: V1 });
    expect(d.get(K)).toMatchObject({ on: true, draft: card('Typed'), typing: { allergies: 'half' } });
    expect(d.get(K)!.newer).toBeUndefined();
    expect(d.undoable(K)).toBeUndefined();
  });
  it('STORY-051 only text in a list box counts as typed', () => {
    d.open(K, card('Old'), V1);
    d.update(K, { typing: { allergies: '', conditions: 'x', medicines: '' } });
    d.cancel(K);
    expect(d.undoable(K)).toBe('cancel');
  });
  it('STORY-051 a change of "I have told them" counts as typed', () => {
    d.open(K, card('Old'), V1);
    d.update(K, { draft: { ...card('Old'), contact: { name: '', relationship: '', phone: '', told: true } } });
    d.cancel(K);
    expect(d.undoable(K)).toBe('cancel');
  });
  it('STORY-051 nothing typed (also: typed and taken back): no Undo', () => {
    d.open(K, card('Old'), V1);
    d.cancel(K);
    expect(d.undoable(K)).toBeUndefined();
    typed('Old');
    d.cancel(K);
    expect(d.undoable(K)).toBeUndefined();
  });
  it('STORY-051 a card changed meanwhile: Undo brings the notice with it', () => {
    typed();
    d.cancel(K);
    d.undo(K, { card: { ...card('Old'), bloodGroup: 'A+' }, since: V2 });
    expect(d.get(K)!.newer?.since).toBe(V2);
    expect(d.get(K)!.draft).toEqual({ ...card('Typed'), bloodGroup: 'A+' });
  });
  it('STORY-051 no card to check against: the draft comes back on the version it had, so Save still checks', () => {
    typed();
    d.cancel(K);
    d.undo(K);
    expect(d.get(K)).toMatchObject({ on: true, since: V1, draft: card('Typed') });
  });
  it('STORY-051 while saving, or after a save with no answer: no Undo', () => {
    typed();
    d.sent(K);
    d.cancel(K);
    expect(d.undoable(K)).toBeUndefined();
    clearEmergencyDrafts();
    typed();
    d.update(K, { status: 'unsure' });
    d.cancel(K);
    expect(d.undoable(K)).toBeUndefined();
    expect(d.get(K)).toBeUndefined();
  });
  it.each([
    ['sign-out', () => clearEmergencyDrafts()],
    ['the snackbar ending or leaving the person', () => d.forget()],
    ['another person\'s form', () => d.open('acct:other', null, null)],
    ['typing again', () => { d.open(K, card('Old'), V1); d.update(K, { draft: card('Newer') }); }],
    ['typing in a list box', () => { d.open(K, card('Old'), V1); d.update(K, { typing: { allergies: 'n', conditions: '', medicines: '' } }); }],
    ['a save', () => { d.open(K, card('Old'), V1); d.sent(K); }],
  ])('STORY-051 forgotten after %s, so Undo never overwrites newer typing', (_, then) => {
    typed();
    d.cancel(K);
    then();
    expect(d.undoable(K)).toBeUndefined();
    const before = d.get(K);
    d.undo(K);
    expect(d.get(K)).toBe(before);
  });
});

describe('STORY-051 Undo after "Delete what I typed"', () => {
  const changed = () => { typed(); d.moved(K, { card: card('Theirs'), since: V2 }, d.get(K)!.opened); };
  it('STORY-051 the form shows the new card; Undo puts the draft and the notice back, as a new opening', () => {
    changed();
    const was = d.get(K)!;
    d.discardTyped(K);
    expect(d.get(K)).toMatchObject({ on: true, from: card('Theirs'), since: V2 });
    expect(d.get(K)!.draft).toBeUndefined();
    expect(d.undoable(K)).toBe('discard');
    const opened = d.get(K)!.opened;
    d.undo(K);
    expect(d.get(K)).toMatchObject({ draft: was.draft, newer: was.newer });
    expect(d.get(K)!.opened).toBeGreaterThan(opened);
  });
  it('STORY-051 no notice, no discard', () => {
    typed();
    d.discardTyped(K);
    expect(d.get(K)!.draft).toEqual(card('Typed'));
    expect(d.undoable(K)).toBeUndefined();
  });
});
