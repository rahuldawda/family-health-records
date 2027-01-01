// STORY-088 (design review of S4-10, web): the last check is held for a second, the owner and managed steps have a way back, "Keep my account" on the pending screen shows busy, error and offline,
// and the done screen says how to change your mind. Not a protected test.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { DeleteAccountScreen } from '../src/DeleteAccountScreen.tsx';
import { DeletionPendingScreen } from '../src/DeletionPendingScreen.tsx';

const render = (el: React.ReactElement) => renderToString(<I18nextProvider i18n={createI18n({ locale: 'en-IN' }).instance}>{el}</I18nextProvider>).replace(/<!-- -->/g, '');
const noop = () => {};
const h = { onDownloadFirst: noop, onStart: noop, onKeep: noop, onConfirm: noop, onConfirmLast: noop, onTransfer: noop, onDone: noop, onRetry: noop };
const S = { deleteBy: '2027-01-12T10:00:00.000Z', cancelUntil: '2026-12-27T10:00:00.000Z', backupsGoneBy: '2027-01-19T10:00:00.000Z', canKeep: true, onKeep: noop, onSignOut: noop };

describe('STORY-088 design review of the delete screens (web)', () => {
  it('STORY-088 the last check "Yes, delete" starts held (aria-disabled), and "Keep my account" is not', () => {
    const html = render(<DeleteAccountScreen {...h} step="confirm_last" />);
    expect(html).toMatch(/data-testid="delete-confirm-last"[^>]*aria-disabled="true"/);
    expect(html).not.toMatch(/data-testid="delete-cancel"[^>]*aria-disabled/);
  });
  it('STORY-088 the owner and managed steps offer "Keep my account" to go back', () => {
    for (const step of ['owner', 'managed'] as const) expect(render(<DeleteAccountScreen {...h} step={step} count={2} onLeave={noop} />)).toMatch(/data-testid="delete-leave"[^>]*>Keep my account/);
  });
  it('STORY-088 the done screen says how to change your mind, with the time of day, and gives the 30-day date', () => {
    const html = render(<DeleteAccountScreen {...h} step="done" result={{ requestedAt: '2026-12-20T10:00:00.000Z', cancelUntil: '2026-12-27T10:00:00.000Z', deleteBy: '2027-01-12T10:00:00.000Z', backupsGoneBy: '2027-01-19T10:00:00.000Z' }} />);
    expect(html).toMatch(/You can change your mind until 27 Dec 2026, \d{1,2}:\d{2} (am|pm)\. To keep it, sign in again before then\./);
    expect(html).toContain('fully deleted by 19 Jan 2027');
  });
  it('STORY-088 the explain step carries the compliance wording: backups, and the note with a random number', () => {
    const html = render(<DeleteAccountScreen {...h} step="explain" />);
    expect(html).toContain('Copies in our nightly backup expire on their own and are all gone within 30 days of your request.');
    expect(html).toContain('A random number marks it for about 30 days after your data is removed, so a restored backup cannot bring your account back.');
  });
  it('STORY-088 the managed step names the controls: Open Family, choose the person, hand over or Withdraw consent', () => {
    expect(render(<DeleteAccountScreen {...h} step="managed" count={2} />)).toContain('Open Family, choose each person, then hand each one over or choose Withdraw consent first.');
  });
  it('STORY-088 "Keep my account" on the pending screen: busy says so and is aria-disabled; a failure and offline are said in words', () => {
    const busy = render(<DeletionPendingScreen {...S} keepState="busy" />);
    expect(busy).toContain('Keeping your account...');
    expect(busy).toMatch(/data-testid="pending-keep"[^>]*aria-disabled="true"/);
    expect(render(<DeletionPendingScreen {...S} keepState="failed" />)).toContain('We could not keep your account. Nothing changed. Try again.');
    expect(render(<DeletionPendingScreen {...S} keepState="offline" />)).toContain('Needs a connection');
  });
});
