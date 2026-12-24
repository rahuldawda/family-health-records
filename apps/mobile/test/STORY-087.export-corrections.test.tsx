// STORY-087 AC10 (Android): "Download my data" on the phone passes the corrections on. The real flow, the real export source and the real archive writer; only the server, the folder picker and React Native are stood in for.
// What an entry says is the core's test (packages/core/test/STORY-087.export-corrections.test.ts). Synthetic people and values only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createExportSource, type FamilyApi } from '@fhr/core';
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
const OTHER = 'a0000000-0000-4000-8000-000000000002';
const MINE = 'b0000000-0000-4000-8000-000000000001';
const THEIRS = 'b0000000-0000-4000-8000-000000000002';
const content = (value: string) => ({ value_original: value, unit_original: 'mg/dL', marker_code: '13457-7', flag: null, verification_status: 'confirmed', doc_type: 'lab_report', doc_date: '2025-11-30' });
const change = (profile: string, actor: string, before: string, after: string) => ({ id: `c-${before}`, at: '2026-12-15T10:00:00+00:00', profile_id: profile, actor_account_id: actor, before: content(before), after: content(after), reason_code: 'read_wrong', reason: null, erased_at: null });

let changes: 'ok' | 'refused' = 'ok';
const TABLES: Record<string, unknown[]> = {
  memberships: [{ account_id: ME, group_id: 'g1', role: 'member', own_profile_id: MINE }],
  accounts: [{ display_name: 'Meena Member' }],
  profiles: [{ id: MINE, account_id: ME, group_id: 'g1', full_name: 'Meena Member' }, { id: THEIRS, account_id: OTHER, group_id: 'g1', full_name: 'Carol Caregiver' }],
  documents: [], lab_values: [], activity_log: [],
  change_history: [change(MINE, OTHER, '1820', '182'), change(THEIRS, ME, '1999', '199')],
};
const fetchFn = (async (url: string) => {
  const table = new URL(String(url)).pathname.split('/').pop()!;
  if (table === 'change_history' && changes === 'refused') return new Response('{}', { status: 500 });
  return new Response(JSON.stringify(TABLES[table] ?? []), { status: 200, headers: { 'content-type': 'application/json' } });
}) as typeof fetch;
const token = `h.${btoa(JSON.stringify({ sub: ME, email: 'm@example.test' })).replace(/=/g, '')}.s`;
const source = () => createExportSource({ url: 'https://api.example.test', publishableKey: 'synthetic-key', fetchFn }, async () => token);

/** The folder the person picked: what is written into it, and whether the file was kept. */
function folder() {
  const chunks: Uint8Array[] = [];
  const state = { closed: false, deleted: false };
  const saf = { pickDirectory: async () => ({ createFile: () => ({ open: () => ({ writeBytes: async (b: Uint8Array) => { chunks.push(b.slice()); }, close: () => { state.closed = true; } }), delete: () => { state.deleted = true; } }) }) };
  return { saf, state, bytes: () => Buffer.concat(chunks) };
}
/** The files of a stored (uncompressed) zip, read through its central directory. */
function unzip(zip: Buffer): Map<string, string> {
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const files = new Map<string, string>();
  let at = zip.readUInt32LE(end + 16);
  for (let n = 0; n < zip.readUInt16LE(end + 10); n++) {
    const size = zip.readUInt32LE(at + 20); const nameLength = zip.readUInt16LE(at + 28); const local = zip.readUInt32LE(at + 42);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString();
    const data = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    files.set(name, zip.subarray(data, data + size).toString());
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}
const find = (tree: (Node | string)[], id: string): Node | undefined => {
  for (const n of tree) { if (typeof n === 'string') continue; if (n.props['testID'] === id) return n; const c = find(n.children, id); if (c) return c; }
  return undefined;
};
async function download() {
  const picked = folder();
  const el = <ExportFlow scope="mine" source={source} family={{} as FamilyApi} token={async () => token} saf={picked.saf} note={{ read: async () => null, write: async () => {}, clear: async () => {} }} onBack={() => {}} />;
  (find(await renderSettled(el), 'export-start')!.props['onPress'] as () => void)();
  await vi.waitFor(() => expect(picked.state.closed || picked.state.deleted).toBe(true));
  return picked;
}

beforeEach(() => { resetRender(); changes = 'ok'; });

describe('STORY-087 AC10 the Android app passes the corrections on', () => {
  it('STORY-087 AC10 corrections.json in the saved archive holds the old value, the new value, who, when and why, for the person\'s own results only', async () => {
    const picked = await download();
    expect(picked.state.deleted).toBe(false);
    const list = JSON.parse(unzip(picked.bytes()).get('corrections.json')!) as Record<string, unknown>[];
    expect(list).toEqual([expect.objectContaining({
      date: '2026-12-15', at: '2026-12-15T10:00:00+00:00', person: 'Meena Member', changed_by: 'Carol Caregiver', reason: 'The app read it wrong',
      before: expect.objectContaining({ value: '1820', unit: 'mg/dL' }), after: expect.objectContaining({ value: '182', unit: 'mg/dL' }),
    })]);
  });
  it('STORY-087 AC10 the corrections cannot be read: no file is kept that would say there were none', async () => {
    changes = 'refused';
    const picked = await download();
    expect(picked.state.deleted).toBe(true);
  });
});
