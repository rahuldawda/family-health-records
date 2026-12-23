// STORY-110 AC16 / STORY-101 AC10 (Android): the server takes an undo only with the current consent text. The app sends the version of the text it shows, and an app
// holding an older text is told it needs an update; the withdrawal stands. The flow is run with the repo's small hook runner (no DOM). Synthetic people only.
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
const family = vi.hoisted(() => ({ age: 76 }));
vi.mock('@fhr/core', async (original) => ({
  ...(await original<typeof import('@fhr/core')>()),
  accountIdFromToken: () => 'me',
  buildFamily: () => ({ role: 'owner', groupId: 'g', people: [{ id: 'p', name: 'Nani', age: family.age, hasSignIn: false, waiting: false }], members: [], managed: [], nameOfAccount: () => '' }),
  buildLeave: () => ({ forOwner: [], mine: { status: 'none' } }),
}));

const { find, render, reset } = await import('./helpers/hooks.ts');
const { CONSENT_VERSIONS } = await import('@fhr/core');
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');
const { PersonScreen } = await import('../src/PersonScreen.tsx');
const { RecordAgreementScreen } = await import('../src/RecordAgreementScreen.tsx');
const { ChildConsentScreen } = await import('../src/ChildConsentScreen.tsx');

type El = { type?: unknown; props: Record<string, unknown> & { children?: unknown } };
/** The first element of this component in the drawn tree. */
function drawn(node: unknown, type: unknown): El | null {
  if (Array.isArray(node)) { for (const n of node) { const found = drawn(n, type); if (found) return found; } return null; }
  if (!node || typeof node !== 'object') return null;
  const el = node as El;
  return el.type === type ? el : drawn(el.props?.children, type);
}
const tick = () => new Promise((r) => setTimeout(r, 0));

/** Opens the withdrawn person's page and taps "Undo"; the server refuses the text as old. */
async function openUndo(age: number) {
  reset();
  family.age = age;
  const undoWithdrawal = vi.fn(async () => ({ ok: false, status: 409, code: 'consent_outdated' }));
  const api = { loadFamilyRows: async () => ({ ok: true }), recordedProfiles: async () => [], listWithdrawn: async () => ({ ok: true, withdrawn: [] }), loadLeaveRows: async () => ({ ok: true }), undoWithdrawal } as never;
  const props = { api, token: async () => 'token', start: 'family' as const, onExit: () => {} };
  const draw = () => render(FamilyFlow, props);
  draw();
  await tick();
  (drawn(draw(), FamilyScreen)!.props.onOpenPerson as (id: string) => void)('p');
  (drawn(draw(), PersonScreen)!.props.onUndo as () => void)();
  return { draw, undoWithdrawal };
}
const call = (el: El, name: string, value?: unknown) => (el.props[name] as (v?: unknown) => void)(value);

async function expectNeedsUpdate(draw: () => unknown) {
  await tick();
  const tree = draw() as El;
  expect(find(tree, 'update-needed-title', 'testID')?.props.children).toBe('consent.update.title');
  expect(find(tree, 'undo-notice', 'testID')?.props.children).toBe('family.withdraw.undoLeft');
  expect((tree.props.footer as El).props.label).toBe('common.back');
}

describe('STORY-110 AC16 an undo with an older consent text (Android)', () => {
  it('STORY-110 AC16 an adult: the undo carries the managed-adult text version, and the refusal says the app needs an update', async () => {
    const { draw, undoWithdrawal } = await openUndo(76);
    call(drawn(draw(), RecordAgreementScreen)!, 'onMethod', 'oral');
    call(drawn(draw(), RecordAgreementScreen)!, 'onSave');
    await expectNeedsUpdate(draw);
    expect(undoWithdrawal).toHaveBeenCalledWith('token', { profileId: 'p', method: 'oral', attested: true, textVersion: CONSENT_VERSIONS.managed_adult });
  });
  it('STORY-110 AC16 a child: the undo carries the parental text version, and the refusal says the app needs an update', async () => {
    const { draw, undoWithdrawal } = await openUndo(9);
    call(drawn(draw(), ChildConsentScreen)!, 'onAgree');
    await expectNeedsUpdate(draw);
    expect(undoWithdrawal).toHaveBeenCalledWith('token', { profileId: 'p', method: 'button', attested: true, textVersion: CONSENT_VERSIONS.parental });
  });
});
