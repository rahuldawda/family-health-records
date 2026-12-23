// STORY-051: saving the emergency card with no answer reads the card again; when nothing can be read, only that it may not be saved is said.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cardToRow, clearEmergencyDrafts } from '@fhr/core';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Text: 'Text', ScrollView: 'ScrollView', BackHandler: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { EmergencyFlow } = await import('../src/emergency/EmergencyFlow.tsx');

const ME = '00000000-0000-4000-8000-000000000001';
const TOKEN = `x.${btoa(JSON.stringify({ sub: ME }))}.x`;
const CARD = { bloodGroup: 'O+' as const, allergies: ['Penicillin'], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } };

async function save(read: 'there' | 'not there' | 'unreadable') {
  let saving = false;
  const api = {
    loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-me' }], profiles: [{ id: 'p-me', full_name: 'Asha', date_of_birth: '1950-01-01', account_id: ME, managed_by: null, relationship: null, approved_at: null, group_id: 'g' }] }),
    emergencyCard: async () => ({ ok: true, row: null }),
    offlineEmergencyCards: async () => ({ ok: true, cards: [] }),
    emergencyCardPort: () => ({
      upsert: async () => { saving = true; throw new TypeError('timed out'); },
      get: async () => {
        if (read === 'unreadable') throw new TypeError('timed out');
        return { data: saving && read === 'there' ? cardToRow(CARD, { now: new Date() }) : null, error: null };
      },
    }),
  } as never;
  const token = async () => TOKEN;
  const props = { api, store: null, token, online: true, look: 'standard', canOpen: async () => false, onCall: () => {}, onExit: () => {} } as never;
  const draw = () => runner.current!.settle(EmergencyFlow, props);
  if (all(await draw(), 'WhoseCard').length) all(await draw(), 'WhoseCard')[0]!.props['onOpen']('p-me');
  all(await draw(), 'EmergencyCardView')[0]!.props['onEdit']();
  all(await draw(), 'EditEmergencyCard')[0]!.props['onSave'](CARD);
  const tree = await draw();
  return { editing: all(tree, 'EditEmergencyCard')[0]?.props['status'] as string | undefined };
}

describe('STORY-051 saving the emergency card with no answer', () => {
  beforeEach(() => { runner.current!.reset(); clearEmergencyDrafts(); });
  it('STORY-051 closes the form when the card reads back as sent', async () => { expect((await save('there')).editing).toBeUndefined(); });
  it('STORY-051 says it could not save when the card reads otherwise', async () => { expect((await save('not there')).editing).toBe('failed'); });
  it('STORY-051 says only that it may not be saved when the card cannot be read', async () => { expect((await save('unreadable')).editing).toBe('unsure'); });
});
