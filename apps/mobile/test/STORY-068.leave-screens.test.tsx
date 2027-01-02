// STORY-068 (UI, mobile): the leave page, the owner's requests, and STORY-069 the remove confirm. Server render; the exact words and test ids are pinned by
// e2e/mobile/STORY-068-leave-group.yaml and e2e/web/STORY-068-leave-group.spec.ts. Copy: docs/design/mobile/family-setup.md FS-7, FS-8, FS-9.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byId, isDisabled, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');
const { LeaveRequestsScreen } = await import('../src/LeaveRequestsScreen.tsx');
const { LeaveScreen } = await import('../src/LeaveScreen.tsx');
const { RemoveMemberDialog } = await import('../src/RemoveMemberDialog.tsx');
const { RemovedScreen } = await import('../src/RemovedScreen.tsx');
const { RoleSheet } = await import('../src/RoleSheet.tsx');

const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const leave = (o: Record<string, unknown> = {}) => render(<LeaveScreen isOwner={false} counts={{ goes: 2, stays: 1 }} status="form" onConfirm={noop} onCancel={noop} onTransfer={noop} onCancelRequest={noop} {...o} />);

describe('STORY-068 AC10 the leave page says what goes and what stays before asking', () => {
  it('STORY-068 AC10 the title, your page with its number of reports, and what stays with its number', () => {
    const html = leave();
    expect(text(byId(html, 'leave-title'))).toBe('Leave the family');
    expect(text(byId(html, 'leave-goes'))).toMatch(/^Your page with 2 reports on it\./);
    expect(text(byId(html, 'leave-stays'))).toBe('1 report you added for someone else.'); // under the heading "What stays"
    expect(text(byId(leave({ counts: { goes: 2, stays: 3 } }), 'leave-stays'))).toBe('3 reports you added for other people.');
    expect(pageText(html)).toContain('You will start a new family of your own.');
  });
  it('STORY-068 AC10 one report and no reports read correctly', () => {
    expect(text(byId(leave({ counts: { goes: 1, stays: 0 } }), 'leave-goes'))).toMatch(/with 1 report on it/);
    expect(text(byId(leave({ counts: { goes: 0, stays: 0 } }), 'leave-goes'))).toBe('Your page (no reports yet) and your emergency card.');
    expect(byId(leave({ counts: { goes: 0, stays: 0 } }), 'leave-stays'), 'nothing stays, so nothing is said').toBeNull();
  });
  it('STORY-068 AC1 "Ask to leave" and Cancel; nothing is asked by showing the page', () => {
    const html = leave();
    expect(text(byId(html, 'leave-confirm'))).toBe('Ask to leave');
    expect(text(byId(html, 'leave-cancel'))).toBe('Cancel');
    expect(isDisabled(byId(html, 'leave-confirm'))).toBe(false);
  });
  it('STORY-068 offline the button is disabled and says "Needs a connection"; working says "Asking..."; failure says nothing was changed', () => {
    const off = leave({ online: false });
    expect(isDisabled(byId(off, 'leave-confirm'))).toBe(true);
    expect(text(byId(off, 'leave-reason'))).toBe('Needs a connection');
    expect(isDisabled(byId(leave({ busy: 'working' }), 'leave-confirm'))).toBe(true);
    expect(text(byId(leave({ busy: 'working' }), 'leave-confirm'))).toBe('Asking...');
    expect(text(byId(leave({ busy: 'failed' }), 'leave-banner'))).toBe('Nothing was changed. Try again.');
  });
  it('STORY-068 AC1 once asked the page says "Waiting for the owner" and offers no second ask', () => {
    const html = leave({ status: 'pending' });
    expect(text(byId(html, 'leave-pending'))).toBe('Waiting for the owner');
    expect(byId(html, 'leave-confirm')).toBeNull();
  });
  it('STORY-068 FS-9 a pending request can be withdrawn: "Cancel request", "Cancelling..." while it works, disabled with "Needs a connection" offline, failure says nothing was changed', () => {
    const html = leave({ status: 'pending' });
    expect(text(byId(html, 'leave-cancel-request'))).toBe('Cancel request');
    expect(isDisabled(byId(html, 'leave-cancel-request'))).toBe(false);
    expect(text(byId(leave({ status: 'pending', busy: 'working' }), 'leave-cancel-request'))).toBe('Cancelling...');
    expect(isDisabled(byId(leave({ status: 'pending', busy: 'working' }), 'leave-cancel-request'))).toBe(true);
    const off = leave({ status: 'pending', online: false });
    expect(isDisabled(byId(off, 'leave-cancel-request'))).toBe(true);
    expect(text(byId(off, 'leave-reason'))).toBe('Needs a connection');
    expect(text(byId(leave({ status: 'pending', busy: 'failed' }), 'leave-banner'))).toBe('Nothing was changed. Try again.');
    expect(byId(leave(), 'leave-cancel-request')).toBeNull();
  });
  it('STORY-068 AC7 a declined person is told "Your request was declined" and may ask again', () => {
    const html = leave({ declined: true });
    expect(text(byId(html, 'leave-declined'))).toBe('Your request was declined');
    expect(byId(html, 'leave-confirm')).not.toBeNull();
  });
  it('STORY-068 AC8 the owner is told "You are the owner. Make someone else the owner first." and has no confirm button', () => {
    const html = leave({ isOwner: true });
    expect(text(byId(html, 'leave-owner-note'))).toBe('You are the owner. Make someone else the owner first.');
    expect(byId(html, 'leave-confirm')).toBeNull();
    expect(text(byId(html, 'leave-transfer'))).toBe('Transfer ownership');
  });
  it('STORY-068 AC7 the Family page says "Your request was declined" for a declined person only when asked to', () => {
    const people = [{ id: 'p', name: 'Mina Member', age: 41, isYou: true, hasSignIn: true }];
    const on = { onOpenPerson: noop, onApprove: noop, onAdd: noop, onInvite: noop, onRoles: noop, onRequests: noop, onLeave: noop };
    expect(text(byId(render(<FamilyScreen role="member" people={people} leaveDeclined {...on} />), 'leave-declined'))).toBe('Your request was declined');
    expect(byId(render(<FamilyScreen role="member" people={people} {...on} />), 'leave-declined')).toBeNull();
  });
});

describe('STORY-068 the owner\'s leave requests', () => {
  const requests = [{ id: 'r1', name: 'Mina Member', requestedAt: '2026-12-20T10:00:00Z', goes: 2, stays: 1 }];
  const screen = (o: Record<string, unknown> = {}) => render(<LeaveRequestsScreen requests={requests} onApprove={noop} onConfirmApprove={noop} onCancelApprove={noop} onDecline={noop} {...o} />);
  it('STORY-068 AC10 a row names the person, the date, what goes and what stays, with Approve and Decline', () => {
    const html = screen();
    const row = text(byId(html, 'leave-request-r1'));
    expect(row).toContain('Mina Member asks to leave');
    expect(row).toContain('20 Dec 2026');
    expect(row).toContain('2 reports');
    expect(row).toContain('Stays here: 1 report Mina Member added for others.');
    expect(text(byId(html, 'leave-approve-r1'))).toBe('Approve');
    expect(text(byId(html, 'leave-decline-r1'))).toBe('Decline');
  });
  it('STORY-068 AC3 approving asks once: "Approve and move? This cannot be undone." with Cancel before the button that moves', () => {
    const html = screen({ confirmId: 'r1' });
    expect(text(byId(html, 'leave-approve-text'))).toBe('Approve and move? This cannot be undone.');
    expect(html.indexOf('leave-approve-cancel')).toBeLessThan(html.indexOf('leave-approve-yes'));
    expect(text(byId(html, 'leave-approve-yes'))).toBe('Approve and move');
    expect(byId(screen(), 'leave-approve-text')).toBeNull();
  });
  it('STORY-068 states: empty "No leave requests", offline disables both buttons, failure says nothing was changed, a decline is announced', () => {
    expect(text(byId(screen({ requests: [] }), 'requests-empty'))).toBe('No leave requests');
    const off = screen({ online: false });
    expect(isDisabled(byId(off, 'leave-approve-r1'))).toBe(true);
    expect(isDisabled(byId(off, 'leave-decline-r1'))).toBe(true);
    expect(text(byId(off, 'requests-reason'))).toBe('Needs a connection');
    expect(text(byId(screen({ busy: 'failed' }), 'requests-banner'))).toBe('Nothing was changed. Try again.');
    expect(text(byId(screen({ declined: true }), 'requests-notice'))).toBe('Declined');
  });
});

describe('STORY-069 AC2 the removed member\'s phone', () => {
  it('STORY-069 AC2 SI-6 says "You are no longer in this family", that the owner removed them, and has one OK button', () => {
    const html = render(<RemovedScreen onOk={noop} />);
    expect(text(byId(html, 'removed-title'))).toBe('You are no longer in this family');
    expect(text(byId(html, 'removed-body'))).toBe('The owner removed you from this family. Your records saved on this phone have been removed.');
    expect(text(byId(html, 'removed-ok'))).toBe('OK');
  });
});

describe('STORY-069 the owner removes a member', () => {
  it('STORY-069 the role sheet offers "Remove from family" only when the owner passes it, and offline it is disabled with the reason', () => {
    const base = { name: 'Mina Member', current: 'member' as const, onPick: noop, onClose: noop };
    expect(byId(render(<RoleSheet {...base} />), 'role-remove')).toBeNull();
    expect(text(byId(render(<RoleSheet {...base} onRemove={noop} />), 'role-remove'))).toBe('Remove from family');
    const off = render(<RoleSheet {...base} onRemove={noop} online={false} />);
    expect(isDisabled(byId(off, 'role-remove'))).toBe(true);
    expect(text(byId(off, 'role-remove-reason'))).toBe('Needs a connection');
  });
  it('STORY-069 the confirm names the person, says what goes and what stays and that it cannot be undone; Cancel is first', () => {
    const html = render(<RemoveMemberDialog name="Mina Member" onCancel={noop} onConfirm={noop} />);
    expect(text(byId(html, 'remove-confirm-text'))).toBe('Remove Mina Member? Their own reports go with them, as if they had left. Reports they added for others stay. This cannot be undone.');
    expect(html.indexOf('remove-confirm-cancel')).toBeLessThan(html.indexOf('remove-confirm-yes'));
    expect(text(byId(html, 'remove-confirm-cancel'))).toBe('Cancel');
    expect(text(byId(html, 'remove-confirm-yes'))).toBe('Remove');
  });
  it('STORY-069 states: working "Removing..." is disabled, failure says nothing was changed, offline says "Needs a connection"', () => {
    const working = render(<RemoveMemberDialog name="Mina" status="working" onCancel={noop} onConfirm={noop} />);
    expect(text(byId(working, 'remove-confirm-yes'))).toBe('Removing...');
    expect(isDisabled(byId(working, 'remove-confirm-yes'))).toBe(true);
    expect(text(byId(render(<RemoveMemberDialog name="Mina" status="failed" onCancel={noop} onConfirm={noop} />), 'remove-banner'))).toBe('Nothing was changed. Try again.');
    const off = render(<RemoveMemberDialog name="Mina" online={false} onCancel={noop} onConfirm={noop} />);
    expect(isDisabled(byId(off, 'remove-confirm-yes'))).toBe(true);
    expect(text(byId(off, 'remove-reason'))).toBe('Needs a connection');
  });
  it('STORY-093 pseudo-locale: the leave and remove screens are catalogue strings, so no English is left in en-XA', () => {
    const xa = pageText(render(<LeaveScreen isOwner={false} counts={{ goes: 2, stays: 1 }} status="form" onConfirm={noop} onCancel={noop} onTransfer={noop} onCancelRequest={noop} />, 'en-XA'));
    for (const s of ['Leave the family', 'Ask to leave', 'What goes with you']) expect(xa, s).not.toContain(s);
    expect(pageText(render(<RemoveMemberDialog name="Mina" onCancel={noop} onConfirm={noop} />, 'en-XA'))).not.toContain('cannot be undone');
  });
});

describe('STORY-068 review fixes (B1, B2, minor 1-5)', () => {
  const requests = [{ id: 'r1', name: 'Mina Member', requestedAt: '2026-12-20T10:00:00Z', goes: 0, stays: 0 }];
  const screen = (o: Record<string, unknown> = {}) => render(<LeaveRequestsScreen requests={requests} onApprove={noop} onConfirmApprove={noop} onCancelApprove={noop} onDecline={noop} {...o} />);
  it('STORY-068 FS-8 with no reports the row uses no-report wording, not "0 reports"', () => {
    const row = text(byId(screen(), 'leave-request-r1'));
    expect(row).toContain('Goes with Mina Member: no reports yet.');
    expect(row).toContain('Stays here: no reports Mina Member added for others.');
    expect(row).not.toContain('0 reports');
  });
  it('STORY-068 FS-8 working words: Approve and move says "Approving...", only the working row\'s Decline says "Declining..."', () => {
    expect(text(byId(screen({ confirmId: 'r1', busy: 'working', workingId: 'r1', action: 'approve' }), 'leave-approve-yes'))).toBe('Approving...');
    expect(text(byId(screen({ busy: 'working', workingId: 'r1', action: 'decline' }), 'leave-decline-r1'))).toBe('Declining...');
    expect(text(byId(screen({ busy: 'working', workingId: 'other', action: 'decline' }), 'leave-decline-r1'))).toBe('Decline');
  });
  it('STORY-068 FS-8 each row names who asks', () => {
    const html = screen();
    expect(html).toContain('Mina Member asks to leave');
  });
  it('STORY-068 AC8 the owner is told both in one line, once (STORY-122)', () => {
    const html = leave({ isOwner: true });
    expect(text(byId(html, 'leave-owner-note'))).toBe('You are the owner. Make someone else the owner first.');
    expect(pageText(html).match(/the owner/g)).toHaveLength(2);
  });
});
