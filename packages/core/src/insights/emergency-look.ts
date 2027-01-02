// STORY-133 (docs/design/look/components.md section 6): what the drawn emergency card needs to know of its words, the same for both apps. Pure; nothing is shortened or changed here.
import type { BloodGroup, EmergencyCardInput } from './emergency-card.ts';

/** "AB-" as its letters and its sign, which is drawn; null for "Unknown" and for nothing. */
export function bloodGroupParts(group: BloodGroup | null): { letters: string; sign: '+' | '-' } | null {
  const m = /^(A|B|AB|O)([+-])$/.exec(group ?? '');
  return m ? { letters: m[1]!, sign: m[2] as '+' | '-' } : null;
}

/** The contact as one line: "Asha Rao, daughter". '' with neither. */
export const contactLine = (c: Pick<EmergencyCardInput['contact'], 'name' | 'relationship'>): string => [c.name, c.relationship].filter((x) => x !== '').join(', ');

/** Characters that surely fit one line of the short card, at the usual text size; the screens also measure. */
const FITS = { wide: { allergy: 22, contact: 28, name: 30 }, tall: { allergy: 28, contact: 36, name: 17 } } as const;
/** True when the short card has no room: the long one grows instead, so nothing is ever cut or left out. */
export function cardNeedsRoom(name: string, card: EmergencyCardInput, shape: 'wide' | 'tall'): boolean {
  const f = FITS[shape];
  return card.allergies.length > 2 || card.allergies.some((a) => a.length > f.allergy) || contactLine(card.contact).length > f.contact || name.length > f.name;
}

/** "Metformin 500 mg" with the number and its unit kept together (a no-break space); the words are as typed. The pattern starts at the last digit: no long run is read again from each of its digits. */
export const keepDose = (text: string): string => text.replace(/(\d[,.]*) (mg|mcg|ml|mL|g|IU|units?)\b/g, '$1\u00a0$2');
