import { describe, expect, it } from 'vitest';
import { staleOfflineIds } from '../src/insights/emergency-entry.ts';

const rows = { memberships: [{ account_id: 'me', own_profile_id: 'p-own' }], profiles: [{ id: 'p-own', managed_by: null }, { id: 'p-kid', managed_by: 'me' }, { id: 'p-other', managed_by: 'someone' }] };
describe('STORY-080 R4.3 which saved cards a family read says to drop', () => {
  it('STORY-080 keeps the own card and managed cards, drops a handed-over, unmanaged or deleted person', () => {
    expect(staleOfflineIds(['p-own', 'p-kid'], rows, 'me')).toEqual([]);
    expect(staleOfflineIds(['p-own', 'p-kid', 'p-other', 'p-gone'], rows, 'me')).toEqual(['p-other', 'p-gone']);
  });
  it('STORY-080 a profile whose consent was withdrawn is dropped even while it still lists as managed', () => {
    expect(staleOfflineIds(['p-own', 'p-kid'], rows, 'me', ['p-kid'])).toEqual(['p-kid']);
  });
});
