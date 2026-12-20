// STORY-058 (UI, mobile): the app's profile list shows exactly the profiles the server returns for each role: the visible set for a member and a viewer,
// and the visible set plus P_Y and P_K for the owner and a caregiver; P_K is marked "Waiting for the owner to approve". The list is the Family list (FS-2);
// RLS does the hiding, the screen never filters (STORY-058 edge: "the UI only hides what RLS already denies"). Contract: apps/mobile/src/FamilyScreen.tsx,
// docs/testing/SLICE3_ACCEPTANCE.md section 6. Each person: { id, name, age, isYou?, hasSignIn, waiting? }.
// Ids: family-person-<id> (the row; for the owner a waiting child's row is family-approve-<id>), family-waiting-<id> (the chip).
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, idsOf, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');


const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const on = { onOpenPerson: noop, onApprove: noop, onAdd: noop, onInvite: noop, onRoles: noop, onRequests: noop, onLeave: noop };
const P = {
  O: { id: 'p-o', name: 'Olive Owner', age: 51, hasSignIn: true },
  C: { id: 'p-c', name: 'Carol Caregiver', age: 46, hasSignIn: true },
  M: { id: 'p-m', name: 'Mina Member', age: 41, isYou: true, hasSignIn: true },
  V: { id: 'p-v', name: 'Vik Viewer', age: 36, hasSignIn: true },
  X: { id: 'p-x', name: 'Xavier Xtra', age: 76, hasSignIn: false },
  Y: { id: 'p-y', name: 'Yara Yonder', age: 74, hasSignIn: false },
  K: { id: 'p-k', name: 'Kiran Kid', age: 10, hasSignIn: false, waiting: true },
  K2: { id: 'p-k2', name: 'Kavi Kid', age: 8, hasSignIn: false },
};
const visibleSet = [P.O, P.C, P.M, P.V, P.X, P.K2];
const rowsOf = (html: string) => all(html, (e) => /^family-(person|approve)-/.test(e.attrs['data-testid'] ?? '')).map((e) => e.attrs['data-testid']!.replace(/^family-(person|approve)-/, ''));

describe('STORY-058 the list shows exactly what the server returned', () => {
  it('STORY-058 a member sees exactly the visible set: P_O, P_C, P_M (you), P_V, P_X, P_K2, and no waiting chip', () => {
    const html = render(<FamilyScreen role="member" people={visibleSet} {...on} />);
    expect(rowsOf(html).sort()).toEqual(visibleSet.map((p) => p.id).sort());
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('family-waiting-'))).toHaveLength(0);
    expect(pageText(html)).not.toContain('Waiting for the owner to approve');
  });
  it('STORY-058 a viewer sees the same set', () => {
    expect(rowsOf(render(<FamilyScreen role="viewer" people={visibleSet} {...on} />)).sort()).toEqual(visibleSet.map((p) => p.id).sort());
  });
  it.each(['owner', 'caregiver'] as const)('STORY-058 a %s sees the visible set plus P_Y and P_K, and P_K is marked "Waiting for the owner to approve"', (role) => {
    const set = [...visibleSet, P.Y, P.K];
    const html = render(<FamilyScreen role={role} people={set} {...on} />);
    expect(rowsOf(html).sort()).toEqual(set.map((p) => p.id).sort());
    expect(text(byId(html, 'family-waiting-p-k'))).toBe('Waiting for the owner to approve');
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('family-waiting-'))).toHaveLength(1);
  });
  it('STORY-058 the screen does not drop or add people: a list with one person shows one row, an empty family says "Only you are here so far"', () => {
    const one = render(<FamilyScreen role="member" people={[P.M]} {...on} />);
    expect(rowsOf(one)).toEqual(['p-m']);
    expect(text(byId(one, 'family-empty'))).toBe('Only you are here so far');
    expect(byId(render(<FamilyScreen role="member" people={[P.M, P.V]} {...on} />), 'family-empty')).toBeNull();
  });
  it('STORY-058 no profile of another family can appear: the screen renders only the ids it is given', () => {
    const html = render(<FamilyScreen role="owner" people={[P.O]} {...on} />);
    expect(rowsOf(html)).toEqual(['p-o']);
    expect(pageText(html)).not.toMatch(/Max Member|Ola Owner/);
  });
});

describe('STORY-058 the rows', () => {
  const html = render(<FamilyScreen role="owner" people={[P.M, P.O, P.X, P.K]} {...on} />);
  it('STORY-058 your own row is first and marked "(you)"; each row has the name and the age', () => {
    expect(rowsOf(html)[0]).toBe('p-m');
    expect(text(byId(html, 'family-person-p-m'))).toContain('(you)');
    expect(text(byId(html, 'family-person-p-o'))).toContain('Olive Owner');
    expect(text(byId(html, 'family-person-p-o'))).toMatch(/\b51\b/);
  });
  it('STORY-058 chips: "Has a sign-in" for a person with a login, "No phone" for a managed person; there is no consent chip (A1: a profile cannot exist without its consent)', () => {
    expect(text(byId(html, 'family-person-p-o'))).toContain('Has a sign-in');
    expect(text(byId(html, 'family-person-p-x'))).toContain('No phone');
    expect(pageText(html)).not.toMatch(/Consent not recorded|consent pending/i);
  });
  it('STORY-092 AC7 for the owner a waiting child\'s row opens the approval (family-approve-<id>), not the person page', () => {
    expect(byId(html, 'family-approve-p-k')).not.toBeNull();
    expect(byId(html, 'family-person-p-k')).toBeNull();
    const asCaregiver = render(<FamilyScreen role="caregiver" people={[P.K]} {...on} />);
    expect(byId(asCaregiver, 'family-person-p-k')).not.toBeNull();
    expect(byId(asCaregiver, 'family-approve-p-k')).toBeNull();
  });
  it('STORY-058 the rows are links or buttons in reading order after the h1: h1, then the people, then the actions', () => {
    const order = idsOf(html);
    expect(order[0]).toBe('family-title');
    expect(order.indexOf('family-person-p-m')).toBeLessThan(order.indexOf('family-add'));
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-058 the chips and the empty line are catalogue strings', () => {
    const t = pageText(render(<FamilyScreen role="owner" people={[P.X, P.K]} {...on} />, 'en-XA'));
    for (const s of ['No phone', 'Waiting for the owner to approve']) expect(t, s).not.toContain(s);
  });
});
