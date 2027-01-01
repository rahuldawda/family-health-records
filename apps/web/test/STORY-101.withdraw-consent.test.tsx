// STORY-101 AC9 and AC10 (web): the minimal person page FS-5, the FS-11 "Withdraw consent" dialog, the withdrawn banner and Undo
// (docs/design/web/family-setup.md, "Minimal FS-5 for slice 4" and "FS-11", approved 20 Dec 2026). Contract: apps/web/src/PersonScreen.tsx and
// WithdrawConsentDialog.tsx, docs/testing/SLICE4_ACCEPTANCE.md section S4-4. The server supplies every date; the screens only format them.
//   <PersonScreen person={{ id, name, age, relationship, hasLogin, waiting }} canWithdraw canUndo withdrawal={null | { undoUntil, deleteBy }} now
//                 online? status?="ready"|"loading"|"error"|"no_permission" onBack onWithdraw onUndo onRetry />
//   <WithdrawConsentDialog name kind="adult"|"child" dates={null | { undoUntil, deleteBy, backupsGoneBy }} hasOpenInvite state="ready"|"saving"|"error"|"done"|"not_allowed"
//                 online? onCancel onConfirm onDone />
// The recording steps behind Undo (FS-6 and FS-4 in "undo" use, with their own leave message) and the real clicks are in e2e/web/STORY-101-withdraw-consent.spec.ts.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { PersonScreen } from '../src/PersonScreen.tsx';
import { WithdrawConsentDialog } from '../src/WithdrawConsentDialog.tsx';
import { all, allById, byId, isDisabled, pageText, text } from './helpers/html.ts';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const NANI = { id: 'p-x', name: 'Nani', age: 76, relationship: 'parent', hasLogin: false, waiting: false };
const KAVI = { id: 'p-k', name: 'Kavi', age: 8, relationship: 'child', hasLogin: false, waiting: false };
const DATES = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z', backupsGoneBy: '2027-01-19T10:00:00Z' };
const person = (p: Partial<React.ComponentProps<typeof PersonScreen>> = {}) =>
  render(<PersonScreen person={NANI} canWithdraw canUndo={false} withdrawal={null} now="2026-12-20T10:00:00Z" online onBack={noop} onWithdraw={noop} onUndo={noop} onRetry={noop} {...p} />);
const dialog = (p: Partial<React.ComponentProps<typeof WithdrawConsentDialog>> = {}) =>
  render(<WithdrawConsentDialog name="Nani" kind="adult" dates={DATES} hasOpenInvite={false} state="ready" online onCancel={noop} onConfirm={noop} onDone={noop} {...p} />);

describe('STORY-101 AC9 the minimal person page (web)', () => {
  it('STORY-101 FS-5 shows the name as the one h1, a Back link, the age, the relationship and the chip "No phone" (no sign-in)', () => {
    const html = person();
    expect(all(html, (e) => e.tag === 'h1').map(text)).toEqual(['Nani']);
    expect(byId(html, 'person-back')).not.toBeNull();
    const t = pageText(html);
    expect(t).toContain('76');
    expect(t).toMatch(/parent/i);
    expect(text(byId(html, 'person-chip'))).toBe('No phone');
    expect(text(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: false }), 'person-chip'))).toBe('Has a sign-in');
  });

  it('STORY-101 FS-5 builds only what slice 4 needs: no Reports, Emergency card, Visit summary, Medicines, Show Doctor, Edit details or Invite', () => {
    expect(pageText(person())).not.toMatch(/reports|emergency card|visit summary|medicines|show doctor|edit details|invite/i);
  });

  it('STORY-101 AC9 the "Withdraw consent" row is shown to a person allowed to withdraw, for a managed adult or a child', () => {
    for (const p of [NANI, KAVI]) {
      const row = byId(person({ person: p }), 'person-withdraw');
      expect(row, p.name).not.toBeNull();
      expect(text(row)).toContain('Withdraw consent');
    }
  });

  it('STORY-101 AC9 the row is not shown to anyone else: not allowed, a person with a sign-in, or a child still waiting for approval', () => {
    expect(byId(person({ canWithdraw: false }), 'person-withdraw')).toBeNull();
    expect(byId(person({ person: { ...NANI, hasLogin: true }, canWithdraw: true }), 'person-withdraw')).toBeNull();
    const waiting = person({ person: { ...KAVI, waiting: true }, canWithdraw: true });
    expect(byId(waiting, 'person-withdraw')).toBeNull();
    expect(pageText(waiting)).toContain('Waiting for the owner to approve');
  });

  it('STORY-101 AC9 offline, what is on screen stays and the Withdraw row is disabled with the reason "Needs a connection"', () => {
    const html = person({ online: false });
    expect(pageText(html)).toContain('Nani');
    expect(isDisabled(byId(html, 'person-withdraw'))).toBe(true);
    expect(text(byId(html, 'person-offline-reason'))).toBe('Needs a connection');
    expect(isDisabled(byId(person({ online: true }), 'person-withdraw'))).toBe(false);
    expect(byId(person({ online: true }), 'person-offline-reason')).toBeNull();
  });

  it('STORY-101 the states: loading shows the name and "Loading...", an error shows "Try again", no permission says "You cannot see this page" with Back', () => {
    const loading = person({ status: 'loading' });
    expect(pageText(loading)).toContain('Nani');
    expect(pageText(loading)).toContain('Loading...');
    expect(byId(loading, 'person-withdraw')).toBeNull();
    const failed = person({ status: 'error' });
    expect(all(failed, (e) => e.tag === 'button').map(text)).toContain('Try again');
    const denied = person({ status: 'no_permission' });
    expect(pageText(denied)).toContain('You cannot see this page');
    expect(byId(denied, 'person-back')).not.toBeNull();
    expect(byId(denied, 'person-withdraw')).toBeNull();
  });
});

describe('STORY-101 AC10 a withdrawn profile (web)', () => {
  const withdrawn = { undoUntil: '2026-12-27T10:00:00Z', deleteBy: '2027-01-12T10:00:00Z' };
  it('STORY-101 AC10 within the 7 days the banner says "Consent withdrawn. You can undo this until 27 Dec 2026, 3:30 pm." and the owner or creator sees "Undo withdrawal"', () => {
    const html = person({ withdrawal: withdrawn, canUndo: true, now: '2026-12-22T10:00:00Z' });
    expect(text(byId(html, 'person-withdrawn-banner'))).toBe('Consent withdrawn. You can undo this until 27 Dec 2026, 3:30 pm.');
    expect(text(byId(html, 'person-undo'))).toBe('Undo withdrawal');
    expect(pageText(html), 'the date is formatted, not an ISO string').not.toContain('2026-12-27T');
  });

  it('STORY-101 AC10 everything else is hidden meanwhile: no Withdraw row, nothing to add', () => {
    const html = person({ withdrawal: withdrawn, canUndo: true, now: '2026-12-22T10:00:00Z' });
    expect(byId(html, 'person-withdraw')).toBeNull();
    expect(pageText(html)).not.toMatch(/add a report|upload/i);
  });

  it('STORY-101 AC10 a person who may not undo (a second caregiver) sees the banner but no Undo', () => {
    const html = person({ withdrawal: withdrawn, canUndo: false, now: '2026-12-22T10:00:00Z' });
    expect(byId(html, 'person-withdrawn-banner')).not.toBeNull();
    expect(byId(html, 'person-undo')).toBeNull();
  });

  it('STORY-101 after the 7 days there is no Undo, and the line reads "Consent withdrawn. Reports will be deleted by 12 Jan 2027." (not "were deleted")', () => {
    const html = person({ withdrawal: withdrawn, canUndo: true, now: '2026-12-27T10:00:00Z' });
    expect(byId(html, 'person-undo')).toBeNull();
    expect(text(byId(html, 'person-withdrawn-banner'))).toBe('Consent withdrawn. Reports will be deleted by 12 Jan 2027.');
    expect(pageText(html)).not.toMatch(/were deleted/i);
  });

  it('STORY-101 AC10 offline, Undo is disabled with "Needs a connection"', () => {
    const html = person({ withdrawal: withdrawn, canUndo: true, now: '2026-12-22T10:00:00Z', online: false });
    expect(isDisabled(byId(html, 'person-undo'))).toBe(true);
    expect(text(byId(html, 'person-offline-reason'))).toBe('Needs a connection');
  });
});

describe('STORY-101 AC9 FS-11 the confirm dialog (web)', () => {
  it('STORY-101 AC9 is a modal dialog titled "Withdraw Nani\'s consent", named by its title', () => {
    const html = dialog();
    const d = all(html, (e) => e.tag === 'dialog');
    expect(d).toHaveLength(1);
    const title = all(d[0]!, (e) => e.tag === 'h1' || e.tag === 'h2').map((e) => ({ id: e.attrs.id, t: text(e) }));
    expect(title.map((x) => x.t)).toEqual(['Withdraw Nani\'s consent']);
    expect(d[0]!.attrs['aria-labelledby']).toBe(title[0]!.id);
  });

  it('STORY-101 AC9 says in plain words, in this order: who asked, hidden now, the undo date, the deletion and backup dates (all from the server)', () => {
    const t = pageText(dialog());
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

  it('STORY-101 AC9 for a child the first line asks about the parent or guardian', () => {
    expect(pageText(dialog({ name: 'Kavi', kind: 'child' }))).toContain('Only do this if Kavi\'s parent or guardian asked you to.');
  });

  it('STORY-101 AC8 the invite line appears only when a handover invite is open', () => {
    expect(pageText(dialog({ hasOpenInvite: true }))).toContain('The invite for Nani will stop working.');
    expect(pageText(dialog({ hasOpenInvite: false }))).not.toMatch(/invite/i);
  });

  it('STORY-101 AC9 "Cancel" comes before "Withdraw consent" in the order of the page, and the destructive button is last', () => {
    const buttons = all(dialog(), (e) => e.tag === 'button');
    expect(buttons.map((b) => b.attrs['data-testid'])).toEqual(['withdraw-cancel', 'withdraw-confirm']);
    expect(buttons.map(text)).toEqual(['Cancel', 'Withdraw consent']);
  });

  it('STORY-101 AC9 while the dates are loading the dialog says "Loading..." and the button is disabled; no date is invented', () => {
    const html = dialog({ dates: null });
    expect(pageText(html)).toContain('Loading...');
    expect(isDisabled(byId(html, 'withdraw-confirm'))).toBe(true);
    expect(pageText(html)).not.toMatch(/\d{1,2} (Dec|Jan) 20\d\d/);
  });

  it('STORY-101 AC9 saving shows "Withdrawing..." on a disabled button; an error says "Nothing was changed. Try again."', () => {
    const saving = dialog({ state: 'saving' });
    expect(text(byId(saving, 'withdraw-confirm'))).toBe('Withdrawing...');
    expect(isDisabled(byId(saving, 'withdraw-confirm'))).toBe(true);
    const failed = dialog({ state: 'error' });
    expect(pageText(failed)).toContain('Nothing was changed. Try again.');
    expect(isDisabled(byId(failed, 'withdraw-confirm'))).toBe(false);
  });

  it('STORY-101 AC9 offline the button is disabled with "Needs a connection", and Cancel still works', () => {
    const html = dialog({ online: false });
    expect(isDisabled(byId(html, 'withdraw-confirm'))).toBe(true);
    expect(text(byId(html, 'withdraw-offline-reason'))).toBe('Needs a connection');
    expect(isDisabled(byId(html, 'withdraw-cancel'))).toBe(false);
  });

  it('STORY-101 AC9 done says "Nani\'s consent is withdrawn. You can undo this until 27 Dec 2026, 3:30 pm." with one OK button', () => {
    const html = dialog({ state: 'done' });
    expect(pageText(html)).toContain('Nani\'s consent is withdrawn. You can undo this until 27 Dec 2026, 3:30 pm.');
    expect(all(html, (e) => e.tag === 'button').map(text)).toEqual(['OK']);
    expect(allById(html, 'withdraw-confirm')).toHaveLength(0);
  });

  it('STORY-101 a role that is not allowed, or a stale link, says "You cannot do this for Nani" with Back and no Withdraw button', () => {
    const html = dialog({ state: 'not_allowed' });
    expect(pageText(html)).toContain('You cannot do this for Nani');
    expect(allById(html, 'withdraw-confirm')).toHaveLength(0);
  });
});
