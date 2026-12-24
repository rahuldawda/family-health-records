// STORY-051 (docs/design/web/emergency-card.md): the browser's own leave-page prompt is armed only while the card form holds unsaved edits.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyCard } from '@fhr/core';
import { clearEmergencyDrafts, drafts } from '../src/emergency/drafts.ts';

const listening = new Set<(e: { preventDefault(): void }) => void>();
beforeEach(() => {
  vi.stubGlobal('window', { addEventListener: (n: string, f: never) => { if (n === 'beforeunload') listening.add(f); }, removeEventListener: (n: string, f: never) => { if (n === 'beforeunload') listening.delete(f); } });
});
afterEach(() => { clearEmergencyDrafts(); vi.unstubAllGlobals(); });
const type = () => { drafts.open('me:asha', null); drafts.update('me:asha', { draft: { ...emptyCard(), bloodGroup: 'O+' } }); };
const asked = () => { const preventDefault = vi.fn(); for (const f of listening) f({ preventDefault }); return preventDefault.mock.calls.length; };

describe('STORY-051 the leave-page prompt of the emergency card form', () => {
  it('STORY-051 is not armed while nothing was changed', () => {
    drafts.open('me:asha', null);
    expect(asked()).toBe(0);
  });
  it('STORY-051 asks once while there are unsaved edits, also after more typing', () => {
    type();
    drafts.update('me:asha', { typing: { allergies: 'x', conditions: '', medicines: '' } });
    expect(asked()).toBe(1);
  });
  it.each(['saving', 'cancelling', 'signing out'] as const)('STORY-051 is gone after %s', (how) => {
    type();
    expect(asked()).toBe(1);
    if (how === 'saving') drafts.done('me:asha', drafts.get('me:asha')!.opened); else if (how === 'cancelling') drafts.cancel('me:asha'); else clearEmergencyDrafts();
    expect(asked()).toBe(0);
  });
});
