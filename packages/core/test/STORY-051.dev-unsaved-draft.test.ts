// STORY-051 (web leave-page prompt, docs/design/web/emergency-card.md): when a card form holds something that was typed and not saved. Synthetic values only.
import { beforeEach, describe, expect, it } from 'vitest';
import { clearEmergencyDrafts, emergencyDrafts as drafts, emptyCard } from '../src/index.ts';

const key = 'me:asha';
const typed = { ...emptyCard(), bloodGroup: 'O+' as const };
beforeEach(() => clearEmergencyDrafts());

describe('STORY-051 unsaved emergency card edits', () => {
  it('STORY-051 none before anything is typed, also with the form open', () => {
    expect(drafts.unsaved()).toBe(false);
    drafts.open(key, null);
    expect(drafts.unsaved()).toBe(false);
    drafts.update(key, { draft: emptyCard() });
    expect(drafts.unsaved()).toBe(false);
  });
  it.each([['a changed field', { draft: typed }], ['text not added to its list', { typing: { allergies: 'penicillin', conditions: '', medicines: '' } }]])('STORY-051 %s is unsaved, also after the form is left', (_n, patch) => {
    drafts.open(key, null);
    drafts.update(key, patch);
    drafts.update(key, { on: false });
    expect(drafts.unsaved()).toBe(true);
  });
  it.each(['saved', 'cancelled', 'signed out'] as const)('STORY-051 none once the card is %s', (how) => {
    drafts.open(key, null);
    drafts.update(key, { draft: typed });
    if (how === 'saved') drafts.done(key, drafts.get(key)!.opened); else if (how === 'cancelled') drafts.cancel(key); else clearEmergencyDrafts();
    expect(drafts.unsaved()).toBe(false);
  });
});
