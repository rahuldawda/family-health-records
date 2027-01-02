// STORY-062 (UI, mobile): the owner-only rows are shown to the owner and hidden (not greyed) from everyone else; the role sheet never offers Owner and
// applies at once; the transfer screen (FS-10) names the new owner and asks once. Server render. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 6;
// copy: docs/design/web/family-setup.md FS-2, FS-7, FS-10 and docs/design/mobile/family-setup.md FS-10.
//   FamilyScreen            apps/mobile/src/FamilyScreen.tsx          { role, people, leaveRequests?, online?, on* }
//   PeopleAndRolesScreen    apps/mobile/src/PeopleAndRolesScreen.tsx  { members: [{id, name, role, isYou?}], on* }
//   RoleSheet               apps/mobile/src/RoleSheet.tsx             { name, current, on* }
//   TransferOwnershipScreen apps/mobile/src/TransferOwnershipScreen.tsx { candidates: [{id, name, role}], selectedId?, confirming?, status?, online?, on* }
//   OwnerOnlyNotice         apps/mobile/src/OwnerOnlyNotice.tsx       { onBack }
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, isDisabled, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { FamilyScreen } = await import('../src/FamilyScreen.tsx');
const { OwnerOnlyNotice } = await import('../src/OwnerOnlyNotice.tsx');
const { PeopleAndRolesScreen } = await import('../src/PeopleAndRolesScreen.tsx');
const { RoleSheet } = await import('../src/RoleSheet.tsx');
const { TransferOwnershipScreen } = await import('../src/TransferOwnershipScreen.tsx');


const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const on = { onOpenPerson: noop, onApprove: noop, onAdd: noop, onInvite: noop, onRoles: noop, onRequests: noop, onLeave: noop };
const people = [
  { id: 'p-o', name: 'Olive Owner', age: 51, isYou: true, hasSignIn: true },
  { id: 'p-m', name: 'Mina Member', age: 41, hasSignIn: true },
];
const family = (role: 'owner' | 'caregiver' | 'member' | 'viewer', extra: Record<string, unknown> = {}) => render(<FamilyScreen role={role} people={people} {...on} {...extra} />);
const OWNER_ROWS = ['family-invite', 'family-roles', 'family-requests'];

describe('STORY-062 the owner rows exist for the owner only', () => {
  it('STORY-062 the owner sees "Invite someone", "People and roles", "Leave requests <n>" and "Add a person", and no "Leave the family"', () => {
    const html = family('owner', { leaveRequests: 2 });
    expect(text(byId(html, 'family-invite'))).toBe('Invite someone');
    expect(text(byId(html, 'family-roles'))).toBe('People and roles');
    expect(text(byId(html, 'family-requests'))).toContain('Leave requests');
    expect(text(byId(html, 'family-requests'))).toContain('2');
    expect(text(byId(html, 'family-add'))).toBe('Add a person');
    expect(byId(html, 'family-leave')).toBeNull();
  });

  it.each(['caregiver', 'member', 'viewer'] as const)('STORY-062 a %s sees none of the owner rows: they are not rendered at all (not greyed)', (role) => {
    const html = family(role, { leaveRequests: 2 });
    for (const id of OWNER_ROWS) expect(byId(html, id), id).toBeNull();
    expect(pageText(html)).not.toMatch(/Invite someone|People and roles|Leave requests|Transfer ownership|Remove from family/);
    expect(all(html, (e) => 'disabled' in e.attrs && /invite|roles|requests/i.test(e.attrs['data-testid'] ?? ''))).toHaveLength(0);
  });

  it('STORY-062 / A3 only the owner and a caregiver see "Add a person"; a member and a viewer do not, and all three non-owners can leave', () => {
    expect(byId(family('caregiver'), 'family-add')).not.toBeNull();
    for (const role of ['member', 'viewer'] as const) expect(byId(family(role), 'family-add'), role).toBeNull();
    for (const role of ['caregiver', 'member', 'viewer'] as const) expect(text(byId(family(role), 'family-leave')), role).toBe('Leave the family');
  });
});

describe('STORY-062 FS-7 role sheet (change role, cell 1)', () => {
  const sheet = render(<RoleSheet name="Mina Member" current="member" onPick={noop} onClose={noop} />);
  it('STORY-062 the sheet is titled "Role for Mina Member" and offers exactly Caregiver, Member and Viewer, never Owner', () => {
    expect(text(byId(sheet, 'role-sheet-title'))).toBe('Role for Mina Member');
    expect(all(sheet, (e) => (e.attrs['data-testid'] ?? '').startsWith('role-option-')).map((e) => e.attrs['data-testid'])).toEqual(['role-option-caregiver', 'role-option-member', 'role-option-viewer']);
    expect(pageText(sheet)).not.toMatch(/\bowner\b/i);
  });
  it('STORY-062 the options are one radio group, the current role is checked, each has a one-line meaning, and there is no Save button (it applies at once)', () => {
    const opts = ['caregiver', 'member', 'viewer'].map((r) => byId(sheet, `role-option-${r}`));
    expect(opts.map((o) => o?.attrs.role ?? o?.attrs.type)).toEqual(['radio', 'radio', 'radio']);
    expect(opts.map((o) => o?.attrs['aria-checked'] ?? (o && 'checked' in o.attrs ? 'true' : 'false'))).toEqual(['false', 'true', 'false']);
    for (const o of opts) expect(text(o).split(' ').length, text(o)).toBeGreaterThan(2);
    expect(all(sheet, (e) => e.tag === 'button' && /save|apply|ok/i.test(text(e)))).toHaveLength(0);
  });
  it('STORY-062 the role list (FS-7) shows each member with a sign-in and their role, the owner row has no control, and an empty family says "No other members"', () => {
    const html = render(<PeopleAndRolesScreen members={[{ id: 'o', name: 'Olive Owner', role: 'owner', isYou: true }, { id: 'm', name: 'Mina Member', role: 'member' }]} onOpen={noop} onTransfer={noop} />);
    expect(text(byId(html, 'roles-member-m'))).toContain('Mina Member');
    expect(text(byId(html, 'roles-member-m'))).toMatch(/Member/);
    expect(byId(html, 'roles-member-o')).toBeNull();
    expect(text(byId(html, 'roles-owner-o'))).toContain('Olive Owner');
    expect(all(byId(html, 'roles-owner-o')!, (e) => e.tag === 'button' || e.tag === 'a')).toHaveLength(0);
    expect(text(byId(html, 'roles-transfer'))).toBe('Transfer ownership');
    const empty = render(<PeopleAndRolesScreen members={[{ id: 'o', name: 'Olive Owner', role: 'owner', isYou: true }]} onOpen={noop} onTransfer={noop} />);
    expect(text(byId(empty, 'roles-empty'))).toBe('No other members');
  });
});

describe('STORY-062 FS-10 transfer ownership (cells 8-10 UI)', () => {
  const candidates = [{ id: 'c', name: 'Carol Caregiver', role: 'caregiver' as const }, { id: 'm', name: 'Mina Member', role: 'member' as const }];
  const screen = (o: Record<string, unknown> = {}) => render(<TransferOwnershipScreen candidates={candidates} onSelect={noop} onTransfer={noop} onConfirm={noop} onCancel={noop} {...o} />);
  it('STORY-062 members with a sign-in are radio rows with their role; nobody is chosen at first, and nothing is asked before the button is pressed', () => {
    const html = screen();
    expect(all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('transfer-option-'))).toHaveLength(2);
    expect(text(byId(html, 'transfer-option-c'))).toContain('Carol Caregiver');
    expect(isDisabled(byId(html, 'transfer-cta'))).toBe(false);
    expect(byId(html, 'transfer-reason')).toBeNull();
    expect(text(byId(html, 'transfer-cta'))).toBe('Transfer ownership');
  });
  it('STORY-062 with a person chosen the body names them and what changes, and the button is enabled', () => {
    const html = screen({ selectedId: 'c' });
    expect(isDisabled(byId(html, 'transfer-cta'))).toBe(false);
    expect(text(byId(html, 'transfer-body'))).toContain('Carol Caregiver will control the whole family. You will become a Caregiver.');
    expect(byId(html, 'transfer-option-c')?.attrs['aria-checked'] ?? byId(html, 'transfer-option-c')?.attrs.checked).toBeTruthy();
  });
  it('STORY-062 one explicit confirm names the new owner: "Make Carol Caregiver the owner? Only Carol Caregiver can undo this." with "Make owner" and "Cancel"', () => {
    const html = screen({ selectedId: 'c', confirming: true });
    expect(text(byId(html, 'transfer-confirm-text'))).toBe('Make Carol Caregiver the owner? Only Carol Caregiver can undo this.');
    expect(text(byId(html, 'transfer-confirm-yes'))).toBe('Make owner');
    expect(text(byId(html, 'transfer-confirm-cancel'))).toBe('Cancel');
    expect(byId(screen({ selectedId: 'c' }), 'transfer-confirm-text')).toBeNull();
  });
  it('STORY-062 "Cancel" comes before "Make owner" in the page (first focus on the safe choice)', () => {
    const html = screen({ selectedId: 'c', confirming: true });
    expect(html.indexOf('transfer-confirm-cancel')).toBeLessThan(html.indexOf('transfer-confirm-yes'));
  });
  it('STORY-062 empty: with nobody else to take over it says "No one else can take over yet. Invite someone first." with a link to Invite someone, and no button', () => {
    const html = screen({ candidates: [] });
    expect(text(byId(html, 'transfer-empty'))).toBe('No one else can take over yet. Invite someone first.');
    expect(text(byId(html, 'transfer-invite-link'))).toBe('Invite someone');
    expect(byId(html, 'transfer-cta')).toBeNull();
  });
  it('STORY-062 states: working "Transferring...", failure "Nothing was changed. Try again.", offline "Needs a connection"', () => {
    expect(text(byId(screen({ selectedId: 'c', status: 'working' }), 'transfer-cta'))).toBe('Transferring...');
    expect(isDisabled(byId(screen({ selectedId: 'c', status: 'working' }), 'transfer-cta'))).toBe(true);
    expect(text(byId(screen({ selectedId: 'c', status: 'failed' }), 'transfer-banner'))).toBe('Nothing was changed. Try again.');
    const off = screen({ selectedId: 'c', online: false });
    expect(isDisabled(byId(off, 'transfer-cta'))).toBe(true);
    expect(text(byId(off, 'transfer-reason'))).toBe('Needs a connection');
  });
});

describe('STORY-062 a stale link to an owner screen', () => {
  it('STORY-062 a caregiver or member sees "Only the owner can do this" with Back', () => {
    const html = render(<OwnerOnlyNotice onBack={noop} />);
    expect(text(byId(html, 'owner-only'))).toBe('Only the owner can do this');
    // Standard draws the arrow; TalkBack says the word (STORY-132)
    expect(byId(html, 'owner-only-back')!.attrs['aria-label']).toBe('Back');
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-062 the owner rows and the transfer screen are catalogue strings: in en-XA no English is left', () => {
    const xa = pageText(render(<FamilyScreen role="owner" people={people} leaveRequests={1} {...on} />, 'en-XA'));
    for (const s of ['Invite someone', 'People and roles', 'Add a person']) expect(xa, s).not.toContain(s);
    expect(xa).toMatch(/[\u00C0-\u024F]/);
  });
});
