// STORY-088 AC1, AC2, AC9, AC10, AC11, AC12 (mobile, slice 4, PR S4-10): the screens of "Delete my account" (CN-7, docs/design/mobile/consent.md) and the one screen of a signed-in account with a request under way.
// Contract: docs/testing/s4/S4-10.md. Components: apps/mobile/src/DeleteAccountScreen.tsx and DeletionPendingScreen.tsx (new), presentational, driven by props.
//   DeleteAccountScreen { step: 'explain' | 'confirm' | 'confirm_last' | 'working' | 'done' | 'owner' | 'offline' | 'error', result?: { requestedAt, cancelUntil, deleteBy, backupsGoneBy }, onDownloadFirst, onStart, onKeep, onConfirm, onConfirmLast, onTransfer, onDone, onRetry }
//   DeletionPendingScreen { deleteBy, cancelUntil, backupsGoneBy: ISO strings from the server, canKeep: boolean, onKeep, onSignOut }   (step 'managed' with count: S4-10 decision Q3; testid delete-managed-open)
// The settings list is the one of S4-9 (ConsentSettings with the export rows): the delete row stays the last row of the list, for every role.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n, formatDateTime } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { DeleteAccountScreen } = await import('../src/DeleteAccountScreen.tsx');
const { DeletionPendingScreen } = await import('../src/DeletionPendingScreen.tsx');

// React puts a comment between two pieces of text in one element; the words on screen are what is compared
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
// the sentences come from the catalogue (packages/i18n/locales/en/delete.json); React escapes the text it draws, so the expected text is escaped the same way
const cat = (key: string, o?: Record<string, unknown>) => createI18n({ locale: 'en-IN' }).t(key, o);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
const expectText = (html: string, s: string) => { expect(s, 'the key has a text').not.toMatch(/^del\./); expect(html).toContain(esc(s)); };
const handlers = { onDownloadFirst: noop, onStart: noop, onKeep: noop, onConfirm: noop, onConfirmLast: noop, onTransfer: noop, onDone: noop, onRetry: noop };
const result = { requestedAt: '2026-12-20T10:00:00.000Z', cancelUntil: '2026-12-27T10:00:00.000Z', deleteBy: '2027-01-12T10:00:00.000Z', backupsGoneBy: '2027-01-19T10:00:00.000Z' };
const screen = (step: string, extra: Record<string, unknown> = {}) => render(<DeleteAccountScreen {...handlers} step={step as never} {...extra} />);
const at = (html: string, id: string) => html.indexOf(`data-testid="${id}"`);

describe('STORY-088 CN-7 step 1: what will happen, and the safe choice first', () => {
  const html = screen('explain');
  it('STORY-088 the title and the four things the user is told, in the wording of the design', () => {
    for (const k of ['title', 'body', 'b4', 'b3', 'b1', 'b5', 'b6', 'b7']) expectText(html, cat(`del.${k}`));
    expect(html).not.toMatch(/papers/i); expect(html).not.toContain('Your own reports are removed.');
    const places = ['b4', 'b3', 'b1', 'b5', 'b6', 'b7'].map((k) => html.indexOf(esc(cat(`del.${k}`)))); expect(places, 'the way back comes first').toEqual([...places].sort((a, b) => a - b));
    // the timeline of CONSENT.md C9 stays pinned in numbers: 23 days for live data, 30 days with the backups, 7 days to change one's mind
    expect(cat('del.b3')).toMatch(/\b23 days\b/); expect(cat('del.b3')).toMatch(/\b30 days\b/); expect(cat('del.b4')).toMatch(/\b7 days\b/);
  });

  it('STORY-088 AC1 the three buttons are there: "Download my data first", "Keep my account" and "Delete"', () => {
    expect(html).toMatch(/data-testid="delete-download-first"[^>]*>(?:<[^>]*>)*[^<]*Download my data first/);
    expect(html).toMatch(/data-testid="delete-keep"[^>]*>(?:<[^>]*>)*[^<]*Keep my account/);
    expect(html).toMatch(/data-testid="delete-start"[^>]*>(?:<[^>]*>)*[^<]*Delete</);
  });

  it('STORY-088 the order is Download first, Keep my account, then Delete: the safe choice comes before the destructive one in the page, so it is reached first (and is the first focus)', () => {
    expect(at(html, 'delete-download-first')).toBeGreaterThan(-1);
    expect(at(html, 'delete-download-first')).toBeLessThan(at(html, 'delete-keep'));
    expect(at(html, 'delete-keep')).toBeLessThan(at(html, 'delete-start'));
  });

  it('STORY-088 nothing on this screen has been requested yet: no date, no "received"', () => {
    expect(html).not.toMatch(/Request received/);
    expect(html).not.toMatch(/\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{4}/);
  });
});

describe('STORY-088 CN-7 step 2: the dialog, and Calm Mode\'s second check', () => {
  it('STORY-088 AC1 the dialog asks "Delete your account? After 7 days this cannot be undone." with "Delete my account" and "Keep my account", Keep first', () => {
    const html = screen('confirm');
    expect(html).toContain('Delete your account? After 7 days this cannot be undone.');
    expect(html).toMatch(/data-testid="delete-confirm"[^>]*>(?:<[^>]*>)*[^<]*Delete my account/);
    expect(html).toMatch(/data-testid="delete-cancel"[^>]*>(?:<[^>]*>)*[^<]*Keep my account/);
    expect(at(html, 'delete-cancel')).toBeLessThan(at(html, 'delete-confirm'));
  });

  it('STORY-088 edge, Calm Mode: the second check says "Last check: your own reports will be removed for good. Delete?"', () => {
    const html = screen('confirm_last');
    expect(html).toContain('Last check: your own reports will be removed for good. Delete?');
    expect(html).toMatch(/data-testid="delete-confirm-last"/);
    expect(at(html, 'delete-cancel')).toBeGreaterThan(-1);
    expect(at(html, 'delete-cancel')).toBeLessThan(at(html, 'delete-confirm-last'));
  });

  it('STORY-088 while the request is going out the buttons are gone: no second tap', () => {
    const html = screen('working');
    expect(html).not.toMatch(/data-testid="delete-confirm"|data-testid="delete-start"/);
    expect(html).toMatch(/role="status"|aria-live|data-testid="delete-working"/);
  });
});

describe('STORY-088 AC9, AC11 the confirmation shows both dates, from the server', () => {
  const html = screen('done', { result });
  it('STORY-088 AC11 "You can change your mind until <t + 7 days>" and AC9 "Your account will be fully deleted by <t + 30 days>", in the format of the app, never as ISO text', () => {
    expectText(html, cat('del.untilDate', { date: formatDateTime(result.cancelUntil) }));
    expect(html).toMatch(/\b\d{1,2}:\d{2}\s?(am|pm)\b/i); // the time of day is shown: the last moment to keep the account is an exact time
    expectText(html, cat('del.fullyBy', { date: '19 Jan 2027' }));
    expect(html).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
  it('STORY-088 the request is acknowledged ("Request received") and the screen ends with "OK"', () => {
    expect(html).toMatch(/Request received/);
    expect(html).toMatch(/data-testid="delete-done-ok"[^>]*>(?:<[^>]*>)*[^<]*OK/);
  });
  it('STORY-088 the date the screen shows follows the server\'s answer: another request time gives other dates', () => {
    const other = screen('done', { result: { ...result, cancelUntil: '2027-02-03T10:00:00.000Z', backupsGoneBy: '2027-02-26T10:00:00.000Z' } });
    expect(other).toContain('until 3 Feb 2027');
    expect(other).toContain('by 26 Feb 2027');
  });
  it('STORY-088 no deletion email is promised (OD-012)', () => {
    expect(html).not.toMatch(/e-?mail/i);
  });
});

describe('STORY-088 AC10 the owner, and the failures', () => {
  it('STORY-088 AC10 an owner with other members: "You are the owner. Transfer ownership first." with a "Transfer ownership" button and no delete button', () => {
    const html = screen('owner');
    expect(html).toContain('You are the owner. Transfer ownership first.');
    expect(html).toMatch(/data-testid="delete-transfer"[^>]*>(?:<[^>]*>)*[^<]*Transfer ownership/);
    expect(html).not.toMatch(/data-testid="delete-start"|data-testid="delete-confirm"/);
  });
  it('STORY-088 offline: "Needs a connection" and a way to try again; nothing is said to have been requested', () => {
    const html = screen('offline');
    expect(html).toContain('Needs a connection');
    expect(html).toMatch(/data-testid="delete-retry"/);
    expect(html).not.toMatch(/Request received/);
  });
  it('STORY-088 an error is plain, with "Try again", and shows no code and no technical word', () => {
    const html = screen('error');
    expect(html).toMatch(/data-testid="delete-retry"[^>]*>(?:<[^>]*>)*[^<]*Try again/);
    expect(html).not.toMatch(/\b(500|409|error:|undefined|null|exception)\b/i);
  });
});

describe('STORY-088 AC12 the one screen at sign-in: the day to change your mind comes first (decision Q6)', () => {
  const S = { deleteBy: '2027-01-12T10:00:00.000Z', cancelUntil: '2026-12-27T10:00:00.000Z', backupsGoneBy: '2027-01-19T10:00:00.000Z' };
  it('STORY-088 AC12 under 7 days: "Your account will be deleted by <+23d>. You can keep it until <+7d>." and the "Keep my account" button, from the dates of the server', () => {
    const html = render(<DeletionPendingScreen {...S} canKeep onKeep={noop} onSignOut={noop} />);
    expectText(html, cat('del.pendingBy', { date: '12 Jan 2027' }));
    expectText(html, cat('del.pendingKeepUntil', { date: formatDateTime(S.cancelUntil) }));
    expect(html).toMatch(/\b\d{1,2}:\d{2}\s?(am|pm)\b/i); // the time of day is shown: the last moment to keep the account is an exact time
    expect(html).not.toMatch(/is being deleted on/);
    expect(html).toMatch(/data-testid="pending-keep"[^>]*>(?:<[^>]*>)*[^<]*Keep my account/);
    expect(html).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
  it('STORY-088 AC12 the dates follow the server: other dates give other text', () => {
    const html = render(<DeletionPendingScreen deleteBy="2027-03-01T10:00:00.000Z" cancelUntil="2027-02-07T10:00:00.000Z" backupsGoneBy="2027-03-08T10:00:00.000Z" canKeep onKeep={noop} onSignOut={noop} />);
    expectText(html, cat('del.pendingBy', { date: '1 Mar 2027' }));
    expectText(html, cat('del.pendingKeepUntil', { date: formatDateTime('2027-02-07T10:00:00.000Z') }));
  });
  it('STORY-088 AC12 from day 8 there is no "Keep my account" and no date to change your mind: "deleted by <+23d>" and "fully deleted by <+30d>", and the way out', () => {
    const html = render(<DeletionPendingScreen {...S} canKeep={false} onKeep={noop} onSignOut={noop} />);
    expectText(html, cat('del.pendingBy', { date: '12 Jan 2027' }));
    expectText(html, cat('del.pendingFully', { date: '19 Jan 2027' }));
    expect(html).not.toMatch(/Keep my account|keep it until|27 Dec 2026/);
    expect(html).not.toMatch(/data-testid="pending-keep"/);
    expect(html).toMatch(/data-testid="pending-signout"/);
  });
  it('STORY-088 AC12 and no group data: the screen has no tabs, no names, no reports, nothing but the sentences and the way out', () => {
    const html = render(<DeletionPendingScreen {...S} canKeep onKeep={noop} onSignOut={noop} />);
    expect(html).not.toMatch(/data-testid="(home|reports|more|nav|tab)[^"]*"/i);
    expect((html.match(/<button/g) ?? []).length).toBeLessThanOrEqual(2);
  });
});

describe('STORY-088 the settings list of S4-9 keeps the delete row last', () => {
  const base = { agreedAt: '2026-12-19T10:00:00Z', policyVersion: 'privacy-v1', onOpenPolicy: noop, onDeleteAccount: noop, onDownloadMine: noop, onExportFamily: noop };
  it.each(['owner', 'caregiver', 'member', 'viewer'] as const)('STORY-088 AC1 for the %s: the delete row is there, and after every other row of the list', (role) => {
    const html = render(<ConsentSettings {...base} role={role} />);
    const del = at(html, 'consent-delete-account');
    expect(del).toBeGreaterThan(-1);
    for (const id of ['consent-open-policy', 'export-mine', 'export-family']) if (at(html, id) > -1) expect(at(html, id), id).toBeLessThan(del);
  });
});

describe('STORY-088 AC10 a sole owner who looks after people is told to hand them over or withdraw first (decision Q3)', () => {
  it('STORY-088 AC10 the "managed" step says how many people, with one way forward and no delete button', () => {
    const two = screen('managed', { count: 2 });
    expectText(two, cat('del.managed', { count: 2 })); // the sentence of the catalogue (managed_other); it carries the number
    expect(cat('del.managed', { count: 2 })).toContain('2');
    expect(two).toMatch(/data-testid="delete-managed-open"[^>]*>(?:<[^>]*>)*[^<]*(People|Family)/);
    expect(two).not.toMatch(/data-testid="delete-start"|data-testid="delete-confirm"/);
    expectText(screen('managed', { count: 1 }), cat('del.managed', { count: 1 })); // managed_one
  });
  it('STORY-088 AC10 the managed step shows no name and no technical code', () => {
    const html = screen('managed', { count: 3 });
    expect(html).not.toMatch(/managed_profiles_remain|409|undefined|null/);
  });
});
