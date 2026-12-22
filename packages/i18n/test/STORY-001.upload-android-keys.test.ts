// STORY-001, STORY-006, STORY-007 (S5-A7, Android): the catalogue holds the phone's own wording of "Add a report" (docs/design/reviews/s5-a7-android-upload.md, B, C, D, E), on top of the keys of S5-A6. Wording belongs to design and
// compliance: this test checks that each key exists, is filled in and uses only its placeholders, and pins only the rules that the design states in words: the HEIC text does not say "iPhone" (Android phones make HEIC too), the
// password text does not send a phone user to a "PDF viewer", the offline text says the file must be chosen again, and the photos line says the app does not read photos yet. Contract: docs/testing/s5/S5-A7.md.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const u = (JSON.parse(readFileSync(resolve(import.meta.dirname, '../locales/en/upload.json'), 'utf8')) as { upload: Record<string, unknown> }).upload;
const get = (k: string): string => k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown> | undefined)?.[p], u) as string;
const NEEDED: Record<string, string[]> = {
  chooseHintPhone: [], choosePhotosHintPhone: [], pageLabel: ['n'], pageLoading: ['n'], pageMoved: ['n', 'to'], pageOf: ['n', 'total'], savedTo: ['name'], savedNotRead: [], heicPhone: [], offlineSavePhone: [], chooseFirst: [],
  addPage: [], earlier: [], later: [], deletePage: [], 'refused.encryptedPhone': [],
};

describe('STORY-001 the phone\'s upload keys exist, are filled in, and use only their placeholders', () => {
  it.each(Object.entries(NEEDED))('STORY-001 upload.%s has text with the placeholders %j', (key, vars) => {
    const s = get(key); expect(typeof s, key).toBe('string'); expect(s.trim().length, key).toBeGreaterThan(2);
    for (const x of vars) expect(s, `${key} has {{${x}}}`).toContain(`{{${x}}}`); for (const m of s.matchAll(/\{\{(\w+)\}\}/g)) expect(vars, `${key} uses only its placeholders`).toContain(m[1]);
    expect(s, key).not.toMatch(/undefined|null|\[object|TODO/); expect(s, key).not.toMatch(/\bsafe\b|\bdanger|\bvirus|\bmalicious/i);
  });
  it('STORY-001 design E the HEIC text is for any phone: HEIC is named, "iPhone" is not, and the way out is a screenshot', () => { expect(get('heicPhone')).toMatch(/HEIC/); expect(get('heicPhone')).not.toMatch(/iphone/i); expect(get('heicPhone')).toMatch(/screenshot/i); });
  it('STORY-001 design E the phone\'s password text asks for a copy without a password and does not send the person to a PDF viewer', () => { expect(get('refused.encryptedPhone')).toMatch(/password/i); expect(get('refused.encryptedPhone')).not.toMatch(/PDF viewer/i); });
  it('STORY-001 design E the offline text says the file must be chosen again if the person leaves the screen', () => { expect(get('offlineSavePhone')).toMatch(/connection/i); expect(get('offlineSavePhone')).toMatch(/choose the file again/i); });
  it('STORY-001 design B the photo row says the photos are saved and not read yet; the file row names WhatsApp', () => { expect(get('choosePhotosHintPhone')).toMatch(/not read|does not read|cannot read/i); expect(get('chooseHintPhone')).toMatch(/WhatsApp/); });
  it('STORY-001 design D the saved line is "Saved to <name>\'s reports."', () => { expect(get('savedTo').replace('{{name}}', 'Asha')).toBe("Saved to Asha's reports."); });
  it('STORY-007 AC7 the removed pages sentence is the one of the story, on the phone too', () => { expect(get('removedPages_other').replace('{{count}}', '2')).toBe('2 pages removed (blank or graph pages).'); });
});
