// STORY-133 (docs/design/look/components.md section 6): the words of the drawn emergency card. Made-up data.
import { describe, expect, it } from 'vitest';
import { BLOOD_GROUPS, bloodGroupParts, cardNeedsRoom, contactLine, emptyCard, keepDose } from '../src/index.ts';

const card = (o: Partial<ReturnType<typeof emptyCard>> = {}) => ({ ...emptyCard(), ...o });
describe('STORY-133 the drawn emergency card', () => {
  it('STORY-133 AC9 every blood group is its letters and its sign; "Unknown" and nothing have none to draw', () => {
    expect(BLOOD_GROUPS.map((g) => { const p = bloodGroupParts(g); return p ? p.letters + p.sign : null; })).toEqual(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', null]);
    expect(bloodGroupParts(null)).toBeNull();
  });
  it('STORY-133 AC10 more than two allergies, a long one, a long contact or a long name needs the long card', () => {
    expect(cardNeedsRoom('Lakshmi Rao', card({ allergies: ['Penicillin', 'Sulfa drugs'] }), 'wide')).toBe(false);
    expect(cardNeedsRoom('Lakshmi Rao', card({ allergies: ['a', 'b', 'c'] }), 'wide')).toBe(true);
    expect(cardNeedsRoom('Lakshmi Rao', card({ allergies: ['Ibuprofen and other painkillers'] }), 'tall')).toBe(true);
    expect(cardNeedsRoom('Lakshmi Rao', card({ contact: { name: 'Anantha Padmanabhan Venkatesan', relationship: 'neighbour', phone: '', told: true } }), 'wide')).toBe(true);
    expect([cardNeedsRoom('Lakshmi Venkataraman', card(), 'wide'), cardNeedsRoom('Lakshmi Venkataraman', card(), 'tall')]).toEqual([false, true]);
  });
  it('STORY-133 AC10 the contact in one line, and a dose that is not split; the words stay as typed', () => {
    expect([contactLine({ name: 'Asha Rao', relationship: 'daughter' }), contactLine({ name: 'Asha Rao', relationship: '' }), contactLine({ name: '', relationship: '' })]).toEqual(['Asha Rao, daughter', 'Asha Rao', '']);
    expect(keepDose('Metformin 500 mg, twice a day')).toBe('Metformin 500\u00a0mg, twice a day');
    expect(keepDose('Vitamin D 60,000 IU')).toBe('Vitamin D 60,000\u00a0IU');
    expect(keepDose('2 tablets of grandma\u2019s mix')).toBe('2 tablets of grandma\u2019s mix');
  });
});
