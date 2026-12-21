import { describe, expect, it } from 'vitest';
import { canEditCard, whoToAsk } from '../src/insights/emergency-entry.ts';

describe('STORY-051 who may edit a card (the server rule, PRD role matrix)', () => {
  it('STORY-051 an owner and a caregiver may edit any person, a member only their own, a viewer nobody', () => {
    for (const role of ['owner', 'caregiver'] as const) { expect(canEditCard(role, 'p-x', 'p-me')).toBe(true); expect(canEditCard(role, 'p-x', null)).toBe(true); }
    expect(canEditCard('member', 'p-me', 'p-me')).toBe(true); expect(canEditCard('member', 'p-x', 'p-me')).toBe(false); expect(canEditCard('member', 'p-x', null)).toBe(false);
    expect(canEditCard('viewer', 'p-me', 'p-me')).toBe(false); expect(canEditCard(undefined, 'p-me', 'p-me')).toBe(false); expect(canEditCard(null, 'p-me', 'p-me')).toBe(false);
  });
});
describe('STORY-051 whom a Calm person is told to ask when a card is missing', () => {
  const rows = {
    memberships: [{ account_id: 'a-owner', role: 'owner' }, { account_id: 'a-care', role: 'caregiver' }, { account_id: 'a-mem', role: 'member' }],
    profiles: [
      { id: 'p-owner', full_name: 'Olive Owner', account_id: 'a-owner', managed_by: null }, { id: 'p-care', full_name: 'Cara Caregiver', account_id: 'a-care', managed_by: null },
      { id: 'p-mem', full_name: 'Mel Member', account_id: 'a-mem', managed_by: null }, { id: 'p-kid', full_name: 'Kid', account_id: null, managed_by: 'a-care' },
    ],
  };
  it('STORY-051 the manager of a managed person, else the owner', () => {
    expect(whoToAsk(rows, 'p-kid', 'a-mem')).toBe('Cara Caregiver'); expect(whoToAsk(rows, 'p-mem', 'a-mem')).toBe('Olive Owner');
  });
  it('STORY-051 never the person asking, and null when no name is known', () => {
    expect(whoToAsk(rows, 'p-mem', 'a-owner')).toBeNull(); expect(whoToAsk({ memberships: [], profiles: [] }, 'p-x', 'a-mem')).toBeNull();
  });
});
