// STORY-088: "Delete my account" with no answer reads the deletion status and goes by it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { DeleteFlow } = await import('../src/DeleteFlow.tsx');

const OPEN = { state: 'cancellable', requested_at: '2026-12-23T00:00:00Z', cancel_until: '2026-12-30T00:00:00Z', delete_by: '2027-01-15T00:00:00Z', backups_gone_by: '2027-01-22T00:00:00Z' };
const LOST = () => Promise.reject(new TypeError('timed out'));

async function send(status: object | null) {
  const family = { requestDeletion: LOST, deletionStatus: async () => status } as never;
  const props = { family, token: async () => 't', calm: false, signOutHere: vi.fn(async () => {}), wipeCache: vi.fn(async () => {}), onDeleted: vi.fn(), onDownloadFirst: () => {}, onTransfer: () => {}, onOpenPeople: () => {}, onBack: () => {} };
  const signedOut = () => props.signOutHere;
  const draw = async () => all(await runner.current!.settle(DeleteFlow, props), 'DeleteAccountScreen')[0]!.props;
  (await draw())['onStart']();
  (await draw())['onConfirm']();
  return { screen: await draw(), onDeleted: props.onDeleted, signOut: signedOut() };
}

describe('STORY-088 delete my account with no answer', () => {
  beforeEach(() => { runner.current!.reset(); });
  it('STORY-088 says the request was received when the status shows it', async () => {
    const r = await send(OPEN);
    expect(r.onDeleted).toHaveBeenCalledWith({ requestedAt: OPEN.requested_at, cancelUntil: OPEN.cancel_until, deleteBy: OPEN.delete_by, backupsGoneBy: OPEN.backups_gone_by });
    expect(r.signOut).toHaveBeenCalledOnce();
  });
  it.each([['there is none', { state: 'none' }], ['it cannot be read', null]])('STORY-088 says only that it needs a connection when %s', async (_n, status) => {
    const r = await send(status);
    expect(r.screen['step']).toBe('offline');
    expect(r.onDeleted).not.toHaveBeenCalled();
    expect(r.signOut).not.toHaveBeenCalled();
  });
});
