// STORY-087 AC13 (OD-049, web): the owner's family copy made in the browser leaves out a person whose consent is withdrawn. The real page, the real export source and the real archive writer; only the server and
// the browser's download are stood in for. The rule in full is the core's test (packages/core/test/STORY-087.withdrawn-left-out.test.ts). Synthetic people and values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createExportSource, createSignExport, type ExportScope } from '@fhr/core';
import { all } from './helpers/mount.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/mount.ts').mounter> }));
vi.mock('react', async (original) => {
  const { mounter } = await import('./helpers/mount.ts');
  runner.current = mounter();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('../src/router.ts', async (original) => ({ ...(await original<typeof import('../src/router.ts')>()), navigate: vi.fn() }));
vi.mock('../src/useOnline.ts', () => ({ useOnline: () => true }));
vi.mock('../src/role.ts', () => ({ loadRole: async () => 'owner' }));
const file = vi.hoisted(() => ({ chunks: [] as Uint8Array[], saved: false }));
vi.mock('../src/export-sink.ts', async (original) => {
  const { createZipArchive } = await import('@fhr/core');
  return { ...(await original<typeof import('../src/export-sink.ts')>()), createBrowserSink: async () => ({ k: 'ready', save: () => { file.saved = true; }, writer: createZipArchive((c) => { file.chunks.push(c.slice()); }) }) };
});
const { ExportPage } = await import('../src/ExportPage.tsx');

const ME = 'a0000000-0000-4000-8000-000000000001';
const MINE = 'b0000000-0000-4000-8000-000000000001';
const NANI = 'b0000000-0000-4000-8000-000000000002';
const report = (n: number, profile: string) => ({ id: `d0000000-0000-4000-8000-00000000000${n}`, profile_id: profile, uploaded_by: ME, doc_type: 'lab_report', doc_date: '2026-11-20', mime_type: 'application/pdf', size_bytes: 3, deleted_at: null, status: 'ready' });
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

/** Makes the family copy, or the person's own. The archive is not compressed, so its bytes hold every word that is in it. */
async function copy(scope: ExportScope = 'family') {
  const exportSource = () => createExportSource({ url: 'https://api.example.test', publishableKey: 'synthetic-key', fetchFn }, async () => token, scope === 'family' ? createSignExport() : undefined);
  const family = { recordExport: async () => true, recordExportSaved: async () => true };
  const props = { s: { exportSource, family, manager: { getAccessToken: async () => token } } as never, scope };
  const screen = async () => all(await runner.current!.settle(ExportPage, props), 'ExportScreen')[0]?.props;
  await vi.waitFor(async () => expect(await screen()).toBeDefined());
  (await screen())!['onStart']();
  await vi.waitFor(async () => expect((await screen())!['view'].k).toMatch(/^(done|failed)$/));
  return { view: (await screen())!['view'], text: Buffer.concat(file.chunks).toString('latin1') };
}

beforeEach(() => {
  runner.current!.reset(); file.chunks = []; file.saved = false; vi.spyOn(console, 'info').mockImplementation(() => undefined);
  vi.stubGlobal('location', { pathname: '/elsewhere' }); vi.stubGlobal('window', { addEventListener: () => {}, removeEventListener: () => {} });
});

describe('STORY-087 AC13 the web app leaves out a person whose consent is withdrawn', () => {
  it('STORY-087 AC13 the saved archive holds nothing of them, and the others are in it', async () => {
    withdrawn = () => Response.json({ profiles: [{ profile_id: NANI }] });
    const { view, text } = await copy();
    expect(view).toMatchObject({ k: 'done', files: 1, missing: 0 }); expect(file.saved).toBe(true);
    expect(text).toContain(`documents/${MINE}/${report(1, MINE).id}.pdf`);
    for (const gone of [NANI, 'Nani', report(2, NANI).id, '98765', 'consent_withdraw', 'Contact of Nana']) expect(text, gone).not.toContain(gone);
  });
  it('STORY-087 AC13 after the undo they are in the next archive', async () => {
    withdrawn = () => Response.json({ profiles: [] });
    const { view, text } = await copy();
    expect(view).toMatchObject({ k: 'done', files: 2 });
    for (const back of ['Nani Synthetic', `documents/${NANI}/${report(2, NANI).id}.pdf`, '98765']) expect(text, back).toContain(back);
  });
  it('STORY-087 AC13 the list cannot be read: the page says that the export failed, and nothing is saved', async () => {
    withdrawn = () => new Response('{}', { status: 500 });
    expect((await copy()).view).toMatchObject({ k: 'failed', code: 'failed' }); expect(file.saved).toBe(false);
  });
});

describe('STORY-087 AC14 the web app puts the emergency cards in the file', () => {
  it('STORY-087 AC14 the family copy holds the card of each person', async () => {
    withdrawn = () => Response.json({ profiles: [] });
    const { text } = await copy();
    expect(text).toContain('Contact of Olive'); expect(text).toContain('Contact of Nana');
  });
  it('STORY-087 AC14 "Download my data" holds the own card only', async () => {
    const { view, text } = await copy('mine');
    expect(view).toMatchObject({ k: 'done', files: 1 });
    expect(text).toContain('Contact of Olive'); expect(text).not.toContain('Contact of Nana');
  });
});
