// STORY-092 AC9: on the web too, the answer about one waiting child leaves another child's dialog as it is.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { FamilyFlow } = await import('../src/FamilyFlow.tsx');

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const profile = (id: string, name: string, extra: object = {}) => ({ id, full_name: name, date_of_birth: '1950-01-01', account_id: null, managed_by: ME, relationship: null, approved_at: '2026-01-01T00:00:00Z', group_id: 'g', ...extra });
const child = (id: string, name: string) => profile(id, name, { date_of_birth: '2018-01-01', approved_at: null });

beforeEach(() => { runner.current!.reset(); vi.stubGlobal('document', { querySelector: () => null }); });

describe('STORY-092 a late child answer (web)', () => {
  for (const [label, send] of [['approveChild', 'onApprove'], ['declineChild', 'onConfirmDecline']] as const) {
    it(`STORY-092 AC9 a late ${label} answer for the first child leaves the second child's dialog open`, async () => {
      let answer: (r: unknown) => void = () => {};
      const api = {
        loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-me' }], profiles: [profile('p-me', 'Asha', { account_id: ME, managed_by: null }), child('k-1', 'Kiran'), child('k-2', 'Kavya')] }),
        recordedProfiles: async () => [], listWithdrawn: async () => ({ ok: true, withdrawn: [] }), loadLeaveRows: async () => ({ ok: true, requests: [], documents: [] }),
        [label]: () => new Promise((r) => { answer = r; }),
      } as never;
      const token = async () => TOKEN;
      const show = () => runner.current!.settle(FamilyFlow, { api, token, route: 'family', personId: null } as never);
      const one = async (name: string) => all(await show(), name)[0]!.props;
      (await one('FamilyScreen'))['onApprove']('k-1');
      (await one('ChildApprovalDialog'))[send]();
      (await one('ChildApprovalDialog'))['onCancel']();
      (await one('FamilyScreen'))['onApprove']('k-2');
      await show();
      answer({ ok: true });
      await new Promise((r) => setTimeout(r, 0));
      expect(await one('ChildApprovalDialog')).toMatchObject({ name: 'Kavya', status: 'idle', result: null });
    });
  }
});
