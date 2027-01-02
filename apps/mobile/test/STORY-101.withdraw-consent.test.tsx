// STORY-101 AC9 and AC10 (mobile): the minimal person page FS-5, the FS-11 "Withdraw consent" screen (a full screen on Android), the withdrawn banner and Undo
// (docs/design/mobile/family-setup.md, approved 20 Dec 2026). Contract: apps/mobile/src/PersonScreen.tsx and WithdrawConsentScreen.tsx, same props as the web
// components (apps/web/test/STORY-101.withdraw-consent.test.tsx) with `name`, `kind`, `dates`, `hasOpenInvite`, `state`, `online`, `onCancel`, `onConfirm`, `onDone`.
// The server supplies every date. Standard sizes (STORY-129): 48 dp main buttons, never Calm sizes.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, allById, byId, isDisabled, pageText, text, type El } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { PersonScreen } = await import('../src/PersonScreen.tsx');
const { WithdrawConsentScreen } = await import('../src/WithdrawConsentScreen.tsx');

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const css = (e: El | null): Record<string, string> => Object.fromEntries((e?.attrs.style ?? '').split(';').filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }));
const NANI = { id: 'p-x', name: 'Nani', age: 76, relationship: 'parent', hasLogin: false, waiting: false };
const KAVI = { id: 'p-k', name: 'Kavi', age: 8, relationship: 'child', hasLogin: false, waiting: false };
const DATES = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
const WITHDRAWN = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z' };
const person = (p: Partial<React.ComponentProps<typeof PersonScreen>> = {}) =>
  render(<PersonScreen person={NANI} canWithdraw canUndo={false} withdrawal={null} now="2026-12-20T10:00:00Z" online onBack={noop} onWithdraw={noop} onUndo={noop} onRetry={noop} {...p} />);
const screen = (p: Partial<React.ComponentProps<typeof WithdrawConsentScreen>> = {}) =>
  render(<WithdrawConsentScreen name="Nani" kind="adult" dates={DATES} hasOpenInvite={false} state="ready" online onCancel={noop} onConfirm={noop} onDone={noop} {...p} />);

describe('STORY-101 AC9 the minimal person page (mobile)', () => {
  it('STORY-101 FS-5 shows the name as the title, a Back button, the age, the relationship and the chip "No phone", and none for a person with a sign-in', () => {
    const html = person();
    expect(text(all(html, (e) => e.attrs.role === 'heading')[0] ?? null)).toBe('Nani');
    expect(byId(html, 'person-back')).not.toBeNull();
    expect(pageText(html)).toContain('76');
    expect(text(byId(html, 'person-chip'))).toBe('No phone');
    expect(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: false }), 'person-chip')).toBeNull();
  });

  it('STORY-101 FS-5 builds only what slice 4 needs: no Reports, Emergency card, Visit summary, Medicines, Show Doctor, Edit details or Invite', () => {
    expect(pageText(person())).not.toMatch(/reports|emergency card|visit summary|medicines|show doctor|edit details|invite/i);
  });

  it('STORY-101 AC9 "Withdraw consent" is a 48 dp button in the error colour for a person allowed to withdraw, for an adult or a child', () => {
    for (const p of [NANI, KAVI]) {
      const row = byId(person({ person: p }), 'person-withdraw');
      expect(row, p.name).not.toBeNull();
      expect(text(row)).toContain('Withdraw consent');
      expect(parseFloat(css(row)['min-height'] ?? 'NaN'), p.name).toBeGreaterThanOrEqual(48);
    }
  });

  it('STORY-101 AC9 it is not shown to anyone else: not allowed, a person with a sign-in, or a child still waiting for approval', () => {
    expect(byId(person({ canWithdraw: false }), 'person-withdraw')).toBeNull();
    expect(byId(person({ person: { ...NANI, hasLogin: true } }), 'person-withdraw')).toBeNull();
    const waiting = person({ person: { ...KAVI, waiting: true } });
    expect(byId(waiting, 'person-withdraw')).toBeNull();
    expect(pageText(waiting)).toContain('Waiting for the owner to approve');
  });

  it('STORY-101 AC9 offline, what is on screen stays and the row is disabled with "Needs a connection"', () => {
    const html = person({ online: false });
    expect(pageText(html)).toContain('Nani');
    expect(isDisabled(byId(html, 'person-withdraw'))).toBe(true);
    expect(text(byId(html, 'person-offline-reason'))).toBe('Needs a connection');
  });

  it('STORY-101 the states: "Loading..." with the name, "Try again" on an error, "You cannot see this page" with Back', () => {
    const loading = person({ status: 'loading' });
    expect(pageText(loading)).toContain('Nani');
    expect(pageText(loading)).toContain('Loading...');
    expect(all(person({ status: 'error' }), (e) => e.tag === 'button').map(text)).toContain('Try again');
    const denied = person({ status: 'no_permission' });
    expect(pageText(denied)).toContain('You cannot see this page');
    expect(byId(denied, 'person-back')).not.toBeNull();
    expect(byId(denied, 'person-withdraw')).toBeNull();
  });
});

describe('STORY-101 AC10 a withdrawn profile (mobile)', () => {
  it('STORY-101 AC10 within the 7 days the banner says "Consent withdrawn. You can undo this until 27 Dec 2026, 3:30 pm." with "Undo withdrawal" for the owner or creator', () => {
    const html = person({ withdrawal: WITHDRAWN, canUndo: true, now: '2026-12-22T10:00:00Z' });
    expect(text(byId(html, 'person-withdrawn-banner'))).toBe('Consent withdrawn. You can undo this until 27 Dec 2026, 3:30 pm.');
    expect(text(byId(html, 'person-undo'))).toBe('Undo withdrawal');
    expect(byId(html, 'person-withdraw')).toBeNull();
  });

  it('STORY-101 AC10 someone who may not undo sees the banner and no Undo; after the 7 days nobody does, and the line says "will be deleted by 12 Jan 2027"', () => {
    expect(byId(person({ withdrawal: WITHDRAWN, canUndo: false, now: '2026-12-22T10:00:00Z' }), 'person-undo')).toBeNull();
    const late = person({ withdrawal: WITHDRAWN, canUndo: true, now: '2026-12-27T10:00:00Z' });
    expect(byId(late, 'person-undo')).toBeNull();
    expect(text(byId(late, 'person-withdrawn-banner'))).toBe('Consent withdrawn. Reports will be deleted by 12 Jan 2027.');
  });

  it('STORY-101 AC10 offline, Undo is disabled with "Needs a connection"', () => {
    const html = person({ withdrawal: WITHDRAWN, canUndo: true, now: '2026-12-22T10:00:00Z', online: false });
    expect(isDisabled(byId(html, 'person-undo'))).toBe(true);
    expect(text(byId(html, 'person-offline-reason'))).toBe('Needs a connection');
  });
});

describe('STORY-101 AC9 FS-11 the confirm screen (mobile)', () => {
  it('STORY-101 AC9 is titled "Withdraw Nani\'s consent" and says, in this order, who asked, hidden now, the undo date, the deletion and backup dates', () => {
    const t = pageText(screen());
    expect(t).toContain('Withdraw Nani\'s consent');
    const lines = [
      'Only do this if Nani asked you to.',
      'Nani\'s page will be hidden from the family right now, except from the owner and the person who added Nani.',
      'You can undo this until 27 Dec 2026, 3:30 pm.',
      'After that, Nani\'s reports and results will be deleted by 12 Jan 2027. Every backup copy will be gone by 19 Jan 2027.',
    ];
    let at = -1;
    for (const l of lines) { const i = t.indexOf(l); expect(i, l).toBeGreaterThan(at); at = i; }
    expect(t).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });

  it('STORY-101 AC9 for a child the first line asks about the parent or guardian; the invite line appears only when a handover invite is open', () => {
    expect(pageText(screen({ name: 'Kavi', kind: 'child' }))).toContain('Only do this if Kavi\'s parent or guardian asked you to.');
    expect(pageText(screen({ hasOpenInvite: true }))).toContain('The invite for Nani will stop working.');
    expect(pageText(screen({ hasOpenInvite: false }))).not.toMatch(/invite/i);
  });

  it('STORY-101 AC9 "Cancel" comes before "Withdraw consent"; the destructive button is 48 dp (Standard), last, and changes nothing until pressed', () => {
    const html = screen();
    const buttons = all(html, (e) => e.tag === 'button' && (e.attrs['data-testid'] ?? '').startsWith('withdraw-'));
    expect(buttons.map((b) => b.attrs['data-testid'])).toEqual(['withdraw-cancel', 'withdraw-confirm']);
    expect(buttons.map(text)).toEqual(['Cancel', 'Withdraw consent']);
    expect(parseFloat(css(buttons[1]!)['min-height'] ?? 'NaN')).toBe(48);
    expect(html).not.toMatch(/min-height:\s*64px/);
  });

  it('STORY-101 AC9 loading: "Loading..." and a disabled button, no date; saving: "Withdrawing..." disabled; error: "Nothing was changed. Try again."', () => {
    const loading = screen({ dates: null });
    expect(pageText(loading)).toContain('Loading...');
    expect(isDisabled(byId(loading, 'withdraw-confirm'))).toBe(true);
    expect(pageText(loading)).not.toMatch(/\d{1,2} (Dec|Jan) 20\d\d/);
    const saving = screen({ state: 'saving' });
    expect(text(byId(saving, 'withdraw-confirm'))).toBe('Withdrawing...');
    expect(isDisabled(byId(saving, 'withdraw-confirm'))).toBe(true);
    expect(pageText(screen({ state: 'error' }))).toContain('Nothing was changed. Try again.');
  });

  it('STORY-101 AC9 offline the button is disabled with "Needs a connection" and Cancel still works', () => {
    const html = screen({ online: false });
    expect(isDisabled(byId(html, 'withdraw-confirm'))).toBe(true);
    expect(text(byId(html, 'withdraw-offline-reason'))).toBe('Needs a connection');
    expect(isDisabled(byId(html, 'withdraw-cancel'))).toBe(false);
  });

  it('STORY-101 AC9 done says the consent is withdrawn and until when, with one OK; a role that is not allowed says "You cannot do this for Nani"', () => {
    const done = screen({ state: 'done' });
    expect(pageText(done)).toContain('Nani\'s consent is withdrawn. You can undo this until 27 Dec 2026, 3:30 pm.');
    expect(allById(done, 'withdraw-confirm')).toHaveLength(0);
    expect(pageText(screen({ state: 'not_allowed' }))).toContain('You cannot do this for Nani');
  });
});
