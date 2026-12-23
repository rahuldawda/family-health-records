// STORY-051 (EC-3): what is typed on an emergency card is kept in memory per account and person; sign-out clears it.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmergencyDrafts, emergencyDrafts as d, type EmergencyCardInput } from '../src/index.ts';

const card = (x: string): EmergencyCardInput => ({ bloodGroup: 'O+', allergies: [x], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } });
const openedOf = (key: string) => d.get(key)!.opened;
beforeEach(() => clearEmergencyDrafts());

describe('STORY-051 emergency card drafts', () => {
  it('STORY-051 a draft stays when the form is left, for that account and person only', () => {
    d.open('me:a');
    d.update('me:a', { draft: card('Penicillin') });
    d.update('me:a', { on: false });
    d.open('me:a');
    expect(d.get('me:a')!.draft).toEqual(card('Penicillin'));
    expect(d.get('me:b')).toBeUndefined();
    expect(d.get('other:a')).toBeUndefined();
  });
  it('STORY-051 Cancel and sign-out drop it, and nothing comes back afterwards', () => {
    d.open('me:a');
    const opened = openedOf('me:a');
    d.drop('me:a');
    d.update('me:a', { draft: card('x') }, opened);
    expect(d.get('me:a')).toBeUndefined();
    d.open('me:a');
    clearEmergencyDrafts();
    expect(d.get('me:a')).toBeUndefined();
  });
  it('STORY-051 a save is pending until it is answered; it ends that draft, and the saved values are kept until the card is read', () => {
    d.open('me:a', card('Old'));
    expect(d.get('me:a')!.from).toEqual(card('Old'));
    d.sent('me:a');
    expect([d.pending('me:a'), d.saved('me:a')]).toEqual([true, 0]);
    d.done('me:a', openedOf('me:a'), card('Peanuts'));
    d.answered('me:a');
    expect([d.get('me:a'), d.pending('me:a'), d.saved('me:a'), d.unread('me:a')]).toEqual([undefined, false, 1, card('Peanuts')]);
    d.read('me:a');
    expect(d.unread('me:a')).toBeUndefined();
  });
  it('STORY-051 a save that answers after sign-out keeps no values', () => {
    d.open('me:a');
    const opened = openedOf('me:a');
    clearEmergencyDrafts();
    d.done('me:a', opened, card('Peanuts'));
    expect(d.unread('me:a')).toBeUndefined();
  });
});
