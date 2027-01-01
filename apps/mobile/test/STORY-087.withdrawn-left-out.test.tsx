// STORY-087 AC13 (OD-049, Android): the owner's family copy made on the phone leaves out a person whose consent is withdrawn. The real flow, the real export source and the real archive writer; only the server,
// the folder picker and React Native are stood in for. The rule in full is the core's test (packages/core/test/STORY-087.withdrawn-left-out.test.ts). Synthetic people and values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createExportSource, createSignExport, type ExportScope, type FamilyApi } from '@fhr/core';
import { renderSettled, resetRender, type Node } from './helpers/mini-render.ts';

vi.mock('react', async (original) => ({ ...(await original<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => new Proxy({
  StyleSheet: { create: <T,>(s: T) => s, flatten: (s: unknown) => s }, Platform: { OS: 'android', select: (o: Record<string, unknown>) => o['android'] ?? o['default'] },
  useColorScheme: () => 'light', useWindowDimensions: () => ({ width: 360, height: 800, scale: 1, fontScale: 1 }), findNodeHandle: () => null,
  AccessibilityInfo: { announceForAccessibility: () => {}, setAccessibilityFocus: () => {} }, BackHandler: { addEventListener: () => ({ remove: () => {} }) }, __esModule: true,
} as Record<string, unknown>, { get: (t, k: string) => (k in t ? t[k] : typeof k !== 'string' || k === 'then' || k === 'default' ? undefined : k), has: () => true }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/upload-rn.tsx')).safeAreaStub);

const { ExportFlow } = await import('../src/ExportFlow.tsx');

const ME = 'a0000000-0000-4000-8000-000000000001';
const MINE = 'b0000000-0000-4000-8000-000000000001';
const NANI = 'b0000000-0000-4000-8000-000000000002';
const report = (n: number, profile: string) => ({ id: `d0000000-0000-4000-8000-00000000000${n}`, profile_id: profile, uploaded_by: ME, doc_type: 'lab_report', doc_date: '2026-11-20', mime_type: 'application/pdf', deleted_at: null, status: 'ready' });
const card = (profile: string, contact: string) => ({ profile_id: profile, blood_group: 'O+', allergies: [], conditions: [], medicines: [], contact_name: contact, contact_relationship: 'Sister', contact_phone: '+91 90000 00000', contact_told_at: '2026-12-20T09:00:00Z', updated_at: '2026-12-21T09:00:00Z' });
const TABLES: Record<string, unknown[]> = {
  emergency_cards: [card(MINE, 'Contact of Olive'), card(NANI, 'Contact of Nana')],
  memberships: [{ account_id: ME, group_id: 'g1', role: 'owner', own_profile_id: MINE }], accounts: [{ display_name: 'Olive Owner' }],
  profiles: [{ id: MINE, account_id: ME, group_id: 'g1', full_name: 'Olive Owner' }, { id: NANI, account_id: null, group_id: 'g1', full_name: 'Nani Synthetic' }],
  documents: [report(1, MINE), report(2, NANI)], lab_values: [{ id: 'v1', profile_id: NANI, document_id: report(2, NANI).id, raw_text: 'LDL 98765' }],
  activity_log: [{ id: 'e1', group_id: 'g1', actor_account_id: ME, action: 'consent_withdraw', profile_id: NANI }], change_history: [],
};
let withdrawn: () => Response;
const fetchFn = (async (url: string, init?: RequestInit) => {
  const name = new URL(String(url)).pathname.split('/').pop()!;
  if (name === 'list-withdrawn-profiles') return withdrawn();
  if (name === 'sign-export') return Response.json({ links: (JSON.parse(String(init!.body)) as { document_ids: string[] }).document_ids.map((d) => ({ document_id: d, url: `https://files.example.test/${d}` })) });
  if (name === 'sign-download') return Response.json({ url: 'https://files.example.test/own' });
  if (String(url).startsWith('https://files.')) return new Response('pdf');
  return Response.json(TABLES[name] ?? []);
}) as typeof fetch;
const token = `h.${btoa(JSON.stringify({ sub: ME, email: 'o@example.test' })).replace(/=/g, '')}.s`;
const source = (scope: ExportScope) => createExportSource({ url: 'https://api.example.test', publishableKey: 'synthetic-key', fetchFn }, async () => token, scope === 'family' ? createSignExport() : undefined);
const find = (tree: (Node | string)[], id: string): Node | undefined => {
  for (const n of tree) { if (typeof n === 'string') continue; if (n.props['testID'] === id) return n; const c = find(n.children, id); if (c) return c; }
  return undefined;
};
/** Makes the family copy, or the person's own. The archive is not compressed, so its bytes hold every word that is in it. */
async function copy(scope: ExportScope = 'family') {
  const chunks: Uint8Array[] = []; const state = { closed: false, deleted: false };
  const saf = { pickDirectory: async () => ({ createFile: () => ({ open: () => ({ writeBytes: async (b: Uint8Array) => { chunks.push(b.slice()); }, close: () => { state.closed = true; } }), delete: () => { state.deleted = true; } }) }) };
  const family = { recordExport: async () => true, recordExportSaved: async () => true } as unknown as FamilyApi;
  const el = <ExportFlow scope={scope} source={source} family={family} token={async () => token} saf={saf} note={{ read: async () => null, write: async () => {}, clear: async () => {} }} onBack={() => {}} />;
  (find(await renderSettled(el), 'export-start')!.props['onPress'] as () => void)();
  await vi.waitFor(() => expect(state.closed || state.deleted).toBe(true));
  return { state, text: Buffer.concat(chunks).toString('latin1') };
}

beforeEach(() => { resetRender(); vi.spyOn(console, 'info').mockImplementation(() => undefined); });

describe('STORY-087 AC13 the Android app leaves out a person whose consent is withdrawn', () => {
  it('STORY-087 AC13 the saved archive holds nothing of them, and the others are in it', async () => {
    withdrawn = () => Response.json({ profiles: [{ profile_id: NANI }] });
    const { state, text } = await copy();
    expect(state.deleted).toBe(false);
    expect(text).toContain(`documents/${MINE}/${report(1, MINE).id}.pdf`);
    for (const gone of [NANI, 'Nani', report(2, NANI).id, '98765', 'consent_withdraw', 'Contact of Nana']) expect(text, gone).not.toContain(gone);
  });
  it('STORY-087 AC13 after the undo they are in the next archive', async () => {
    withdrawn = () => Response.json({ profiles: [] });
    const { state, text } = await copy();
    expect(state.deleted).toBe(false);
    for (const back of ['Nani Synthetic', `documents/${NANI}/${report(2, NANI).id}.pdf`, '98765']) expect(text, back).toContain(back);
  });
  it('STORY-087 AC13 the list cannot be read: no file is kept', async () => {
    withdrawn = () => new Response('{}', { status: 500 });
    expect((await copy()).state.deleted).toBe(true);
  });
});

describe('STORY-087 AC14 the Android app puts the emergency cards in the file', () => {
  it('STORY-087 AC14 the family copy holds the card of each person', async () => {
    withdrawn = () => Response.json({ profiles: [] });
    const { text } = await copy();
    expect(text).toContain('Contact of Olive'); expect(text).toContain('Contact of Nana');
  });
  it('STORY-087 AC14 "Download my data" holds the own card only', async () => {
    const { state, text } = await copy('mine');
    expect(state.deleted).toBe(false);
    expect(text).toContain('Contact of Olive'); expect(text).not.toContain('Contact of Nana');
  });
});
