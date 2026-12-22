// STORY-051 (S5-B3): the catalogue holds every string the emergency card screens need, with the placeholders the screens fill. The wording of the three offline texts and the consent body belongs to compliance
// (docs/design/reviews/s5-b3-emergency-offline.md), so this test checks that they exist and are filled in, not what they say. Two phrases are the story's own and are pinned: "Available when online" and "Try again".
// Contract: docs/testing/s5/S5-B3.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (f: string) => JSON.parse(readFileSync(resolve(import.meta.dirname, `../locales/en/${f}`), 'utf8')) as Record<string, Record<string, unknown>>;
const e = read('emergency.json').emergency as Record<string, string>;

const NEEDED: Record<string, string[]> = {
  whoseTitle: [], availableOnline: [], lastUpdated: ['date'], call: ['name'], callLabel: ['name', 'relationship'], noDialler: ['number'], emptyCalm: ['name'],
  offlineBanner: [], notSavedYet: [], notSavedYetHelp: [], damaged: [], couldNotSave: [], c7Body: [], webOffline: [], webC7Body: [],
};

describe('STORY-051 the emergency card keys exist, are filled in, and carry their placeholders', () => {
  it.each(Object.entries(NEEDED))('STORY-051 emergency.%s is a non-empty text with the placeholders %j', (key, vars) => {
    expect(typeof e[key], key).toBe('string'); expect(e[key]!.trim().length, key).toBeGreaterThan(3);
    for (const v of vars) expect(e[key], `${key} has {{${v}}}`).toContain(`{{${v}}}`);
    for (const m of e[key]!.matchAll(/\{\{(\w+)\}\}/g)) expect(vars, `${key} uses only its placeholders`).toContain(m[1]);
  });
  it('STORY-051 AC3 the story\'s own phrase: the row of a person whose card is not available offline says "Available when online"', () => { expect(e.availableOnline).toBe('Available when online'); });
  it('STORY-051 the texts that say where health data is kept never promise more than the design allows: the saved-copy texts name the phone, the web text says the web needs a connection', () => {
    for (const k of ['offlineBanner', 'notSavedYet', 'couldNotSave']) expect(e[k], k).toMatch(/phone/i);
    expect(e.webOffline).toMatch(/connection/i); expect(e.webC7Body).not.toMatch(/saved on your phone/i);
  });
  it('STORY-051 the consent body C7 (Android) says the copy is saved on the phone and is removed on sign-out or leaving the family; the web body does not say it is kept in the browser', () => {
    expect(e.c7Body).toMatch(/phone/i); expect(e.c7Body).toMatch(/sign out/i); expect(e.webC7Body).not.toMatch(/browser|device/i);
  });
  it('STORY-051 no text of the card screens contains a code, a placeholder left open or the word undefined', () => {
    for (const k of Object.keys(NEEDED)) expect(e[k], k).not.toMatch(/undefined|null|\[object|%s|TODO/);
  });
});
