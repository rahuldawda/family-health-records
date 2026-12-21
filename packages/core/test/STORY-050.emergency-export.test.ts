// STORY-087 AC1, AC7 and compliance docs/compliance/EMERGENCY_CONTACT.md section 5 (S5-B2): the emergency card in the exports. Module under test: packages/core/src/export/index.ts runExport(scope, ports)
//   ports.source gains emergencyCards(): Promise<{ profile_id: string; blood_group: string | null; allergies: string[]; conditions: string[]; medicines: string[]; contact_name: string | null; contact_relationship: string | null;
//       contact_phone: string | null; contact_told_at: string | null; updated_at: string; [k: string]: unknown }[]>      whatever the account can read (the database already limits it); the export filters again
//   The archive gets emergency_cards.json (always, an empty list when there is no card) and README.txt names it:
//     "Download my data" (scope 'mine'): only the card of the person's OWN profile; never a card of another person, even one the source returned;
//     "Export everything I can see" (scope 'family', owner): every card of a profile of the family; never one of another family;
//     each entry: { profile_id, profile_name, blood_group, allergies, conditions, medicines, contact: { label: 'Emergency contact (not a user of this app)', name, relationship, phone, told_at }, updated_at } and nothing else
//     (no email or address of the contact, no account id of who saved it).
// Synthetic people only. Contract: docs/testing/s5/S5-B2.md.
import { describe, expect, it } from 'vitest';
import { runExport } from '../src/export/index.ts';

const dec = new TextDecoder();
const P = { own: '00000000-0000-0000-0000-0000000000c3', other: '00000000-0000-0000-0000-0000000000c1', managed: '00000000-0000-0000-0000-0000000000c7', far: '00000000-0000-0000-0000-0000000000c5' };
const card = (profile_id: string, tag: string) => ({ profile_id, blood_group: 'O+', allergies: [`Allergy ${tag}`], conditions: [], medicines: [], contact_name: `Contact ${tag}`, contact_relationship: 'Sister', contact_phone: `+91 90000 0${tag.length}${tag.charCodeAt(0)}`, contact_told_at: '2026-12-20T09:00:00Z', updated_at: '2026-12-21T09:00:00Z', created_by: 'acct-secret', updated_by: 'acct-secret' });
function ports(role: string, cards: ReturnType<typeof card>[]) {
  const files = new Map<string, string>();
  const profiles = [{ id: P.own, group_id: 'g1', full_name: 'Mina Member' }, { id: P.other, group_id: 'g1', full_name: 'Olive Owner' }, { id: P.managed, group_id: 'g1', full_name: 'Xavier Xtra' }, { id: P.far, group_id: 'g2', full_name: 'Ola Other' }];
  return {
    files,
    ports: {
      source: {
        me: async () => ({ accountId: 'a3', role, groupId: 'g1', ownProfileId: P.own, displayName: 'Mina', email: 'm@example.test' }),
        profiles: async () => profiles, documents: async () => [], labValues: async () => [], activity: async () => [],
        emergencyCards: async () => cards, fileLink: async () => null,
      },
      openFile: () => (async function* () {})(),
      writer: { add: async (path: string, data: Uint8Array | AsyncIterable<Uint8Array>) => { if (data instanceof Uint8Array) files.set(path, dec.decode(data)); }, close: async () => {}, abort: async () => {} },
      onProgress: () => {}, recordExport: async () => {}, log: () => {}, now: () => new Date('2026-12-22T10:00:00Z'),
    },
  };
}
const cardsIn = (files: Map<string, string>) => JSON.parse(files.get('emergency_cards.json') ?? 'null') as { profile_id: string; contact: Record<string, unknown>; [k: string]: unknown }[];

describe('STORY-087 AC1 and compliance 5: "Download my data" holds the person\'s own card and nobody else\'s', () => {
  it('STORY-087 AC1 the own card is in emergency_cards.json with the label "Emergency contact (not a user of this app)", the three contact fields and the time of the tick', async () => {
    const w = ports('member', [card(P.own, 'mine')]); await runExport('mine', w.ports as never);
    const [c] = cardsIn(w.files);
    expect(cardsIn(w.files)).toHaveLength(1);
    expect(c).toMatchObject({ profile_id: P.own, profile_name: 'Mina Member', blood_group: 'O+', allergies: ['Allergy mine'], updated_at: '2026-12-21T09:00:00Z' });
    expect(c!.contact).toEqual({ label: 'Emergency contact (not a user of this app)', name: 'Contact mine', relationship: 'Sister', phone: expect.stringContaining('+91 90000'), told_at: '2026-12-20T09:00:00Z' });
  });
  it('STORY-087 AC2 a card of another person is not in it, even when the source returned it (the member\'s export holds only the member\'s own)', async () => {
    const w = ports('member', [card(P.own, 'mine'), card(P.other, 'owner'), card(P.managed, 'managed'), card(P.far, 'faraway')]); await runExport('mine', w.ports as never);
    expect(cardsIn(w.files).map((c) => c.profile_id)).toEqual([P.own]);
    const everything = [...w.files.values()].join('\n');
    for (const t of ['Contact owner', 'Contact managed', 'Contact faraway', 'Allergy owner']) expect(everything, t).not.toContain(t);
  });
  it('STORY-087 AC1 no card yet: the file is there and is an empty list; a caregiver\'s or a viewer\'s own-data export works the same', async () => {
    for (const role of ['owner', 'caregiver', 'member', 'viewer']) { const w = ports(role, []); await runExport('mine', w.ports as never); expect(cardsIn(w.files), role).toEqual([]); }
  });
  it('STORY-087 compliance 1: an entry has only the listed fields; the contact has no email, no address, and the account that saved the card is not named', async () => {
    const w = ports('member', [card(P.own, 'mine')]); await runExport('mine', w.ports as never);
    const [c] = cardsIn(w.files);
    expect(Object.keys(c!).sort()).toEqual(['allergies', 'blood_group', 'conditions', 'contact', 'medicines', 'profile_id', 'profile_name', 'updated_at']);
    expect(Object.keys(c!.contact).sort()).toEqual(['label', 'name', 'phone', 'relationship', 'told_at']);
    expect(w.files.get('emergency_cards.json')).not.toContain('acct-secret');
  });
  it('STORY-087 the README names the file, and says nothing about the contact\'s details', async () => {
    const w = ports('member', [card(P.own, 'mine')]); await runExport('mine', w.ports as never);
    expect(w.files.get('README.txt')).toContain('emergency_cards.json');
    expect(w.files.get('README.txt')).not.toMatch(/Contact mine|\+91/);
  });
});

describe('STORY-087 AC7 and compliance 5: the owner\'s export holds every card of the family and no other family\'s', () => {
  it('STORY-087 AC7 every card of the family, each with its person\'s name and the labelled contact', async () => {
    const w = ports('owner', [card(P.own, 'mine'), card(P.other, 'owner'), card(P.managed, 'managed'), card(P.far, 'faraway')]); await runExport('family', w.ports as never);
    expect(cardsIn(w.files).map((c) => c.profile_id).sort()).toEqual([P.other, P.managed, P.own].sort());
    expect(cardsIn(w.files).find((c) => c.profile_id === P.managed)).toMatchObject({ profile_name: 'Xavier Xtra' });
    for (const c of cardsIn(w.files)) expect(c.contact.label).toBe('Emergency contact (not a user of this app)');
    expect([...w.files.values()].join('\n')).not.toContain('Contact faraway');
  });
  it('STORY-087 AC8 a member, caregiver or viewer cannot run the family export (it refuses before any card is written)', async () => {
    for (const role of ['caregiver', 'member', 'viewer']) { const w = ports(role, [card(P.own, 'mine')]); await expect(runExport('family', w.ports as never), role).rejects.toMatchObject({ code: 'owner_only' }); expect(w.files.has('emergency_cards.json'), role).toBe(false); }
  });
});

describe('STORY-050 compliance 1: the contact is not in what the export logs', () => {
  it('STORY-050 the log events of an export carry codes and counts only, with a contact in the card', async () => {
    const w = ports('owner', [card(P.own, 'mine')]); const logged: unknown[] = []; (w.ports as { log: unknown }).log = (e: string, f?: unknown) => { logged.push([e, f]); };
    await runExport('family', w.ports as never);
    expect(JSON.stringify(logged)).not.toMatch(/Contact mine|\+91|Allergy mine|Mina/);
  });
});
