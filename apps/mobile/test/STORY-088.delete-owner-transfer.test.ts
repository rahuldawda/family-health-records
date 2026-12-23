// STORY-088 AC13 (Android): "Transfer ownership" on the delete screen opens "Transfer ownership" (FS-10) with the choice of a person. Before the fix it opened the Family list.
// The flow is run with the repo's small hook runner (no DOM); AppRoot needs native modules, so its wiring is read from the source, as STORY-051.cold-start-wiring does.
// The device flow is e2e/mobile/STORY-088-delete-owner.yaml. Synthetic people only.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react', async (original) => {
  const { mockReact } = await import('./helpers/hooks.ts');
  const real = await original<typeof import('react')>();
  const base = mockReact(real) as typeof real;
  const useState = base.useState as (v: unknown) => [unknown, (n: unknown) => void];
  return {
    ...base,
    useCallback: <T,>(fn: T) => fn,
    useReducer: (reducer: (s: unknown, a: unknown) => unknown, init: unknown) => { const [s, set] = useState(init); return [s, (a: unknown) => set((x: unknown) => reducer(x, a))]; },
  };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => {
  const { recordingReactNative } = await import('./helpers/recording-rn.tsx');
  const BackHandler = { addEventListener: () => ({ remove: () => {} }) };
  return new Proxy(recordingReactNative, { get: (t, k) => (k === 'BackHandler' ? BackHandler : Reflect.get(t, k)), has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/recording-rn.tsx')).safeAreaStub);
vi.mock('react-native-svg', async () => (await import('./helpers/svg-stub-s5b7.tsx')));
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  accountIdFromToken: () => 'me',
  buildFamily: () => ({ role: 'owner', groupId: 'g', people: [], members: [{ id: 'me', name: 'Olive Owner', role: 'owner' }, { id: 's', name: 'Sita Sister', role: 'member' }], nameOfAccount: () => '' }),
  buildLeave: () => ({ forOwner: [], mine: { status: 'none' } }),
}));

const { render, reset } = await import('./helpers/hooks.ts');
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');
const { TransferOwnershipScreen } = await import('../src/TransferOwnershipScreen.tsx');
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');

const api = { loadFamilyRows: async () => ({ ok: true }), recordedProfiles: async () => [], loadLeaveRows: async () => ({ ok: true }) } as never;
async function open(start: 'family' | 'transfer') {
  reset();
  const props = { api, token: async () => 'token', start, onExit: () => {} };
  render(FamilyFlow, props);
  await new Promise((r) => setTimeout(r, 0));
  return render(FamilyFlow, props);
}
type El = { type?: unknown; props?: { children?: unknown; candidates?: { name: string }[] } };
/** The first element of this component in the drawn tree. */
function drawn(node: unknown, type: unknown): El | null {
  if (Array.isArray(node)) { for (const n of node) { const found = drawn(n, type); if (found) return found; } return null; }
  if (!node || typeof node !== 'object') return null;
  const el = node as El;
  return el.type === type ? el : drawn(el.props?.children, type);
}
const source = (name: string) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');

describe('STORY-088 AC13 "Transfer ownership" leads to the transfer (Android)', () => {
  it('STORY-088 AC13 opened for the transfer, the family flow shows "Transfer ownership" with the people who can take over', async () => {
    const screen = drawn(await open('transfer'), TransferOwnershipScreen);
    expect(screen, '"Transfer ownership" is not drawn').not.toBeNull();
    expect(screen!.props?.candidates?.map((c) => c.name)).toEqual(['Sita Sister']);
  });
  it('STORY-088 AC14 opened as the family, it shows the Family list', async () => {
    expect(drawn(await open('family'), FamilyScreen)).not.toBeNull();
  });
  it('STORY-088 AC13 the delete screen\'s "Transfer ownership" asks for the transfer, and "Go to Family" for the list', () => {
    const app = source('AppRoot.tsx');
    expect(app).toMatch(/onTransfer=\{\(\) => \{ setDeleteOpen\(false\); setTransferFirst\(true\); setScreen\('family'\); \}\}/);
    expect(app).toMatch(/onOpenPeople=\{\(\) => \{ setDeleteOpen\(false\); setTransferFirst\(false\); setScreen\('family'\); \}\}/);
    expect(app).toMatch(/start=\{leaveFromSettings \? 'leave' : transferFirst && screen === 'family' \? 'transfer' : screen\}/);
  });
});
