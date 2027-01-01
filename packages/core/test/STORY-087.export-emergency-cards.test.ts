// STORY-087 AC14 (AC1, AC7): the emergency cards really are in the exports. The real export source (packages/core/src/export/sources.ts) and runExport, with a fake server behind `fetch`: with a fake
// source, nothing showed that the real one never read the cards. The shape of an entry is the test of STORY-050.emergency-export. Synthetic people only.
import { describe, expect, it } from 'vitest';
import { runExport, type ExportPorts, type ExportScope } from '../src/export/index.ts';
import { createExportSource, createSignExport } from '../src/export/sources.ts';

const ME = 'a0000000-0000-4000-8000-000000000001';
const MINE = 'b0000000-0000-4000-8000-000000000001';
const MINA = 'b0000000-0000-4000-8000-000000000002';
const NANI = 'b0000000-0000-4000-8000-000000000003';
const card = (profile: string, tag: string) => ({
  profile_id: profile, blood_group: 'O+', allergies: [`Allergy ${tag}`], conditions: [`Condition ${tag}`], medicines: [`Medicine ${tag}`], contact_name: `Contact ${tag}`, contact_relationship: 'Sister',
  contact_phone: '+91 90000 00000', contact_told_at: '2026-12-20T09:00:00+00:00', updated_at: '2026-12-21T09:00:00+00:00',
});
const jwt = `h.${btoa(JSON.stringify({ sub: ME, email: 'o@example.test' })).replace(/=/g, '')}.s`;

function make(scope: ExportScope, o: { cards?: () => Response; withdrawn?: string[] } = {}) {
  const tables: Record<string, unknown[]> = {
    memberships: [{ account_id: ME, group_id: 'g1', role: 'owner', own_profile_id: MINE }], accounts: [{ display_name: 'Olive Owner' }],
    profiles: [{ id: MINE, account_id: ME, group_id: 'g1', full_name: 'Olive Owner' }, { id: MINA, account_id: 'a2', group_id: 'g1', full_name: 'Mina Member' }, { id: NANI, account_id: null, group_id: 'g1', full_name: 'Nani Synthetic' }],
  };
  const asked: URL[] = [];
  const fetchFn = (async (u: string) => {
    const url = new URL(String(u)); asked.push(url);
    const name = url.pathname.split('/').pop()!;
    if (name === 'list-withdrawn-profiles') return Response.json({ profiles: (o.withdrawn ?? []).map((profile_id) => ({ profile_id })) });
    if (name === 'emergency_cards') return o.cards ? o.cards() : Response.json([card(MINE, 'Olive'), card(MINA, 'Mina'), card(NANI, 'Nani')]);
    return Response.json(tables[name] ?? []);
  }) as unknown as typeof fetch;
  const files = new Map<string, string>(); const state = { closed: false, recorded: 0 };
  const ports: ExportPorts = {
    ...createExportSource({ url: 'https://api.example.test', publishableKey: 'synthetic-key', fetchFn }, async () => jwt, scope === 'family' ? createSignExport() : undefined),
    writer: { add: async (path, data) => { if (data instanceof Uint8Array) files.set(path, new TextDecoder().decode(data)); }, close: async () => { state.closed = true; }, abort: async () => {} },
    onProgress: () => {}, recordExport: async () => { state.recorded += 1; }, log: () => {}, now: () => new Date('2027-01-01T10:00:00Z'),
  };
  return { run: () => runExport(scope, ports), files, state, asked, cards: () => JSON.parse(files.get('emergency_cards.json')!) as Record<string, unknown>[] };
}

describe('STORY-087 AC14 the emergency cards are read from the server', () => {
  it('STORY-087 AC14 the family copy holds the card of each person in it, with every field', async () => {
    const x = make('family'); await x.run();
    expect(x.cards().map((c) => c['profile_name'])).toEqual(['Olive Owner', 'Mina Member', 'Nani Synthetic']);
    expect(x.cards()[1]).toEqual({
      profile_id: MINA, profile_name: 'Mina Member', blood_group: 'O+', allergies: ['Allergy Mina'], conditions: ['Condition Mina'], medicines: ['Medicine Mina'],
      contact: { label: 'Emergency contact (not a user of this app)', name: 'Contact Mina', relationship: 'Sister', phone: '+91 90000 00000', told_at: '2026-12-20T09:00:00+00:00' }, updated_at: '2026-12-21T09:00:00+00:00',
    });
  });
  it('STORY-087 AC14 "Download my data" holds the own card and nobody else\'s, although the server shows the others', async () => {
    const x = make('mine'); await x.run();
    expect(x.cards().map((c) => c['profile_id'])).toEqual([MINE]);
    expect([...x.files.values()].join('\n')).not.toMatch(/Contact (Mina|Nani)/);
  });
  it('STORY-087 AC13 the card of a person whose consent is withdrawn is not in the family copy', async () => {
    const x = make('family', { withdrawn: [NANI] }); await x.run();
    expect(x.cards().map((c) => c['profile_id'])).toEqual([MINE, MINA]);
    expect([...x.files.values()].join('\n')).not.toContain('Nani');
  });
  it('STORY-087 AC14 asks only for the fields that go into the file, not for who saved the card', async () => {
    const x = make('mine'); await x.run();
    const select = x.asked.filter((u) => u.pathname.endsWith('/emergency_cards')).map((u) => u.searchParams.get('select')!.split(',').sort());
    expect(select).toEqual([Object.keys(card(MINE, 'x')).sort()]);
  });
  it('STORY-087 AC14 nobody has a card: the file is there and is an empty list', async () => {
    const x = make('family', { cards: () => Response.json([]) }); await x.run();
    expect(x.cards()).toEqual([]); expect(x.state.closed).toBe(true);
  });
  it.each<[string, ExportScope, () => Response, string]>([
    ['the server fails', 'family', () => new Response('{}', { status: 500 }), 'failed'], ['the server fails', 'mine', () => new Response('{}', { status: 500 }), 'failed'],
    ['the answer is not a list', 'family', () => Response.json({}), 'failed'], ['the connection is gone', 'mine', () => { throw new TypeError('Failed to fetch'); }, 'offline'],
  ])('STORY-087 AC14 %s (%s): the export fails, it never says that there is no card', async (_n, scope, cards, code) => {
    const x = make(scope, { cards });
    await expect(x.run()).rejects.toMatchObject({ code });
    expect(x.files.size).toBe(0); expect(x.state).toEqual({ closed: false, recorded: 0 });
  });
});
