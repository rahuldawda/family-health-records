// STORY-025 / STORY-014 (developer tests; design rule in docs/design/contracts/S5-B9.md): on the Reports list "<n> to check" shows only to someone who can answer the check for that person;
// everybody else reads "Values waiting". The real ReportsContent and rows run; only the person choice and the loaded list are stand-ins. Synthetic data only.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

const state = vi.hoisted(() => {
  const row = (id: string, profileId: string) => ({ id, profileId, typeKey: 'lab_report', documentDate: '2026-06-14', lab: null, handwritten: false, counts: { read: 2, checked: 0, waiting: 2, out: 0, outHigh: 0, outLow: 0 } });
  const rows = [row('mine', 'p1'), row('theirs', 'p2')];
  return { wide: false, list: { status: 'ready', rows, groups: [{ year: '2026', docs: rows }], count: null, years: ['2026'], hasMore: false, older: 'idle', focus: { seq: 0, target: null } } };
});
vi.mock('../src/person/usePersonChoice.ts', () => ({ usePersonChoice: () => ({ status: 'ready', people: [{ id: 'p1', name: 'Asha Synthetic', isYou: true }, { id: 'p2', name: 'Ravi Synthetic', isYou: false }] }) }));
vi.mock('../src/reports/hooks.ts', () => ({ useReportsList: () => ({ subscribe: () => () => {}, state: () => state.list, load: async () => {}, retry: async () => {} }), useMinWidth: () => state.wide }));
const { ReportsContent } = await import('../src/reports/ReportsTab.tsx');

const choice = { resolve: () => ({ everyone: true, personId: null }) };
function chips(role: 'owner' | 'caregiver' | 'member' | 'viewer', wide: boolean) {
  state.wide = wide;
  const html = renderToString(
    <I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>
      <ReportsContent api={{} as never} token={async () => null} online look="standard" choice={choice as never} role={role} />
    </I18nextProvider>,
  ).replaceAll('<!-- -->', '');
  return Object.fromEntries(['mine', 'theirs'].map((id) => [id, html.match(new RegExp(`data-testid="reports-row-waiting-${id}".*?(2 to check|Values waiting)`))?.[1]]));
}

describe('STORY-025 STORY-014 "<n> to check" by role (web)', () => {
  for (const wide of [false, true]) {
    const layout = wide ? 'table' : 'stacked rows';
    for (const role of ['owner', 'caregiver'] as const) it(`STORY-014 AC-7 ${role}, ${layout}: "2 to check" on every person`, () => expect(chips(role, wide)).toEqual({ mine: '2 to check', theirs: '2 to check' }));
    it(`STORY-014 AC-7 member, ${layout}: "2 to check" on their own, "Values waiting" on another person`, () => expect(chips('member', wide)).toEqual({ mine: '2 to check', theirs: 'Values waiting' }));
    it(`STORY-014 AC-7 viewer, ${layout}: "Values waiting" everywhere`, () => expect(chips('viewer', wide)).toEqual({ mine: 'Values waiting', theirs: 'Values waiting' }));
  }
});
