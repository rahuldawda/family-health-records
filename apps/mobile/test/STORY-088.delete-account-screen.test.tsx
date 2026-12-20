// STORY-088 AC1, AC2, AC9, AC10, AC11, AC12 (mobile, slice 4, PR S4-10): the screens of "Delete my account" (CN-7, docs/design/mobile/consent.md) and the one screen of a signed-in account with a request under way.
// Contract: docs/testing/s4/S4-10.md. Components: apps/mobile/src/DeleteAccountScreen.tsx and DeletionPendingScreen.tsx (new), presentational, driven by props.
//   DeleteAccountScreen { step: 'explain' | 'confirm' | 'confirm_last' | 'working' | 'done' | 'owner' | 'offline' | 'error', result?: { requestedAt, cancelUntil, deleteBy, backupsGoneBy }, onDownloadFirst, onStart, onKeep, onConfirm, onConfirmLast, onTransfer, onDone, onRetry }
//   DeletionPendingScreen { deleteOn: ISO string from the server, canKeep: boolean, onKeep, onSignOut }
// The settings list is the one of S4-9 (ConsentSettings with the export rows): the delete row stays the last row of the list, for every role.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { DeleteAccountScreen } = await import('../src/DeleteAccountScreen.tsx');
const { DeletionPendingScreen } = await import('../src/DeletionPendingScreen.tsx');

// React puts a comment between two pieces of text in one element; the words on screen are what is compared
const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const handlers = { onDownloadFirst: noop, onStart: noop, onKeep: noop, onConfirm: noop, onConfirmLast: noop, onTransfer: noop, onDone: noop, onRetry: noop };
const result = { requestedAt: '2026-12-20T10:00:00.000Z', cancelUntil: '2026-12-27T10:00:00.000Z', deleteBy: '2027-01-12T10:00:00.000Z', backupsGoneBy: '2027-01-19T10:00:00.000Z' };
const screen = (step: string, extra: Record<string, unknown> = {}) => render(<DeleteAccountScreen {...handlers} step={step as never} {...extra} />);
const at = (html: string, id: string) => html.indexOf(`data-testid="${id}"`);

describe('STORY-088 CN-7 step 1: what will happen, and the safe choice first', () => {
  const html = screen('explain');
  it('STORY-088 the title and the four things the user is told, in the wording of the design', () => {
    expect(html).toContain('Delete your account');
    expect(html).toMatch(/remove your name, your records and your files from this app/);
    expect(html).toMatch(/added for other people stay with them/);
    expect(html).toMatch(/own (papers|reports) are removed/);
    expect(html).toMatch(/Your family will see that you have left/);
    expect(html).toMatch(/30 days/);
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
  it('STORY-088 AC1 the dialog asks "Delete your account? This cannot be undone." with "Delete my account" and "Keep my account", Keep first', () => {
    const html = screen('confirm');
    expect(html).toContain('Delete your account? This cannot be undone.');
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
    expect(html).toContain('You can change your mind until 27 Dec 2026');
    expect(html).toContain('Your account will be fully deleted by 19 Jan 2027');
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

describe('STORY-088 AC12 the one screen at sign-in', () => {
  it('STORY-088 AC12 under 7 days: "Your account is being deleted on <date>. Keep my account?" with the date of the server and the button', () => {
    const html = render(<DeletionPendingScreen deleteOn="2027-01-12T10:00:00.000Z" canKeep onKeep={noop} onSignOut={noop} />);
    expect(html).toContain('Your account is being deleted on 12 Jan 2027');
    expect(html).toMatch(/Keep my account\?/);
    expect(html).toMatch(/data-testid="pending-keep"[^>]*>(?:<[^>]*>)*[^<]*Keep my account/);
    expect(html).not.toMatch(/\d{4}-\d{2}-\d{2}T/);
  });
  it('STORY-088 AC12 from day 8 there is no "Keep my account": the same sentence, no choice', () => {
    const html = render(<DeletionPendingScreen deleteOn="2027-01-12T10:00:00.000Z" canKeep={false} onKeep={noop} onSignOut={noop} />);
    expect(html).toContain('Your account is being deleted on 12 Jan 2027');
    expect(html).not.toMatch(/Keep my account/);
    expect(html).not.toMatch(/data-testid="pending-keep"/);
    expect(html).toMatch(/data-testid="pending-signout"/);
  });
  it('STORY-088 AC12 and no group data: the screen has no tabs, no names, no reports, nothing but the sentence and the way out', () => {
    const html = render(<DeletionPendingScreen deleteOn="2027-01-12T10:00:00.000Z" canKeep onKeep={noop} onSignOut={noop} />);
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
