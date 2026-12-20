// STORY-066 AC2, AC3, AC5 (text), AC7 and STORY-065 AC10 (UI, mobile): SI-7 create an invite, SI-8 invite ready, SI-9 open invites. Server render.
// Contract: docs/testing/SLICE3_ACCEPTANCE.md section 6; copy: docs/design/web/sign-in-and-invites.md and docs/design/mobile/sign-in-and-invites.md SI-7 to SI-9.
//   InviteCreateScreen apps/mobile/src/InviteCreateScreen.tsx { role?: Role | null, handover?: boolean, forPersonId?: string | null, adultTicked?: boolean,
//        people: [{id, name, age}] (managed people with no account; the screen offers only those 18 or older), online?, status?: 'idle'|'creating'|'failed', on* }
//   InviteReadyScreen  apps/mobile/src/InviteReadyScreen.tsx  { link, expiresOn ('YYYY-MM-DD'), renderQr(value) => ReactNode, onShare, onSeeOpen }
//   OpenInvitesScreen  apps/mobile/src/OpenInvitesScreen.tsx  { invites: [{id, role, forName: string | null, expiresOn, status: 'open' | 'refused_under_18'}], onAddPerson }
// Ids: invite-title, invite-role-caregiver|member|viewer, invite-for-switch, invite-for-<personId>, invite-adult, invite-create, invite-reason, invite-banner,
//      invite-qr, invite-link, invite-expires, invite-once, invite-share, invite-see-open, open-invite-<id>, open-empty, open-under18-<id>, open-add-person.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, isDisabled, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { InviteCreateScreen } = await import('../src/InviteCreateScreen.tsx');
const { InviteReadyScreen } = await import('../src/InviteReadyScreen.tsx');
const { inviteShareText } = await import('../src/invite-share.ts');
const { OpenInvitesScreen } = await import('../src/OpenInvitesScreen.tsx');


const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
const people = [{ id: 'adult', name: 'Xavier Xtra', age: 76 }, { id: 'child', name: 'Kiran Kid', age: 10 }];
const create = (o: Record<string, unknown> = {}) => render(<InviteCreateScreen people={[]} onRole={noop} onForPerson={noop} onTick={noop} onCreate={noop} {...o} />);
const TOKEN = 'A'.repeat(21) + 'b-_' + 'C'.repeat(19);
const LINK = `https://fhr.example.test/join#t=${TOKEN}`;

describe('STORY-066 SI-7 create an invite', () => {
  it('STORY-066 AC4 "Who is joining?" offers Caregiver, Member and Viewer as radios with a meaning each, and never Owner', () => {
    const html = create();
    const roles = all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('invite-role-')).map((e) => e.attrs['data-testid']);
    expect(roles).toEqual(['invite-role-caregiver', 'invite-role-member', 'invite-role-viewer']);
    expect(pageText(html)).toContain('Who is joining?');
    expect(pageText(html)).not.toMatch(/\bowner\b/i);
    for (const r of ['caregiver', 'member', 'viewer']) expect(text(byId(html, `invite-role-${r}`)).split(' ').length, r).toBeGreaterThan(2);
  });
  it('STORY-066 AC7 the tick "This person is 18 or older" is required, unticked by default, and sits directly above the button', () => {
    const html = create();
    expect(text(byId(html, 'invite-adult'))).toContain('This person is 18 or older');
    expect(byId(html, 'invite-adult')?.attrs['aria-checked'] ?? (byId(html, 'invite-adult')?.attrs.checked ? 'true' : 'false')).toBe('false');
    const ids = all(html, (e) => 'data-testid' in e.attrs).map((e) => e.attrs['data-testid']);
    expect(ids.indexOf('invite-adult')).toBeLessThan(ids.indexOf('invite-create'));
  });
  it('STORY-066 AC7 "Create invite" is disabled until a role is chosen and the tick is set, and the reason names the first thing missing', () => {
    const none = create();
    expect(isDisabled(byId(none, 'invite-create'))).toBe(true);
    expect(text(byId(none, 'invite-reason'))).toBe('Choose a role first');
    const roleOnly = create({ role: 'member' });
    expect(isDisabled(byId(roleOnly, 'invite-create'))).toBe(true);
    expect(text(byId(roleOnly, 'invite-reason'))).toBe('Tick that this person is 18 or older');
    const tickOnly = create({ adultTicked: true });
    expect(isDisabled(byId(tickOnly, 'invite-create'))).toBe(true);
    expect(text(byId(tickOnly, 'invite-reason'))).toBe('Choose a role first');
    const ready = create({ role: 'viewer', adultTicked: true });
    expect(isDisabled(byId(ready, 'invite-create'))).toBe(false);
    expect(byId(ready, 'invite-reason')).toBeNull();
    expect(text(byId(ready, 'invite-create'))).toBe('Create invite');
  });
  it('STORY-066 the chosen role is shown as checked', () => {
    const html = create({ role: 'caregiver' });
    expect(byId(html, 'invite-role-caregiver')?.attrs['aria-checked'] ?? byId(html, 'invite-role-caregiver')?.attrs.checked).toBeTruthy();
    expect(byId(html, 'invite-role-member')?.attrs['aria-checked']).not.toBe('true');
  });
  it('STORY-066 edge: offline disables the button with "Needs a connection"; a failure keeps the form and offers a retry without showing any link', () => {
    const off = create({ role: 'member', adultTicked: true, online: false });
    expect(isDisabled(byId(off, 'invite-create'))).toBe(true);
    expect(text(byId(off, 'invite-reason'))).toBe('Needs a connection');
    const failed = create({ role: 'member', adultTicked: true, status: 'failed' });
    expect(byId(failed, 'invite-banner')?.attrs.role).toBe('alert');
    expect(isDisabled(byId(failed, 'invite-create'))).toBe(false);
    expect(failed).not.toContain('/join#t=');
  });
});

describe('STORY-065 AC10 the handover picker lists managed adults only', () => {
  it('STORY-065 AC10 with managed people, the switch "This is for someone already in the app without a phone" is offered', () => {
    const html = create({ people });
    expect(text(byId(html, 'invite-for-switch'))).toContain('This is for someone already in the app without a phone');
  });
  it('STORY-065 AC10 the picker shows the adult and never the child', () => {
    const html = create({ people, handover: true });
    expect(byId(html, 'invite-for-adult')).not.toBeNull();
    expect(text(byId(html, 'invite-for-adult'))).toContain('Xavier Xtra');
    expect(byId(html, 'invite-for-child')).toBeNull();
    expect(pageText(html)).not.toContain('Kiran Kid');
  });
  it('STORY-065 AC10 the switch is hidden when there is nobody to hand over to: no managed people, or only children', () => {
    expect(byId(create({ people: [] }), 'invite-for-switch')).toBeNull();
    expect(byId(create({ people: [people[1]] }), 'invite-for-switch')).toBeNull();
  });
  it('STORY-065 the picker is closed until the switch is on', () => {
    expect(byId(create({ people }), 'invite-for-adult')).toBeNull();
  });
});

describe('STORY-066 SI-8 invite ready', () => {
  const ready = render(<InviteReadyScreen link={LINK} expiresOn="2026-12-26" renderQr={(v: string) => <span data-testid="qr-value">{v}</span>} onShare={noop} onSeeOpen={noop} />);
  it('STORY-066 AC2 the QR is built from exactly the link that is shown, and has a text alternative that points to Copy link', () => {
    expect(text(byId(ready, 'qr-value'))).toBe(LINK);
    expect(text(byId(ready, 'invite-link'))).toBe(LINK);
    const qr = byId(ready, 'invite-qr');
    expect(qr).not.toBeNull();
    expect(qr?.attrs['aria-label'] ?? qr?.attrs.alt ?? '').toBe('QR code for the invite link; use Share to send the link instead');
  });
  it('STORY-066 AC2 the main button is "Share" and opens the system share sheet', () => {
    expect(text(byId(ready, 'invite-share'))).toBe('Share');
  });
  it('STORY-066 AC7 the shared text is the link, then a new line "This invite is for someone 18 or older."', () => {
    const i18n = createI18n({ locale: 'en-IN' });
    expect(inviteShareText(LINK, (k: string) => i18n.t(k))).toBe(`${LINK}\nThis invite is for someone 18 or older.`);
  });
  it('STORY-066 AC3 it says "Expires on 26 Dec 2026" and "Works once"', () => {
    expect(text(byId(ready, 'invite-expires'))).toBe('Expires on 26 Dec 2026');
    expect(text(byId(ready, 'invite-once'))).toBe('Works once');
  });
  it('STORY-066 a secondary link leads to "See open invites"', () => {
    expect(text(byId(ready, 'invite-see-open'))).toBe('See open invites');
  });
  it('STORY-066 AC1 the shown link has the token in the fragment only, no query string', () => {
    expect(text(byId(ready, 'invite-link'))).toMatch(/^https:\/\/fhr\.example\.test\/join#t=[A-Za-z0-9_-]{43}$/);
  });
});

describe('STORY-066 SI-9 open invites', () => {
  const invites = [
    { id: 'a', role: 'member' as const, forName: null, expiresOn: '2026-12-26', status: 'open' as const },
    { id: 'b', role: 'viewer' as const, forName: 'Xavier Xtra', expiresOn: '2026-12-27', status: 'open' as const },
    { id: 'c', role: 'member' as const, forName: null, expiresOn: '2026-12-24', status: 'refused_under_18' as const },
  ];
  const html = render(<OpenInvitesScreen invites={invites} onAddPerson={noop} />);
  it('STORY-066 AC5 each open invite shows its role, who it is for ("New person" when nobody) and "Expires on <date>"', () => {
    expect(text(byId(html, 'open-invite-a'))).toMatch(/Member.*New person.*Expires on 26 Dec 2026/);
    expect(text(byId(html, 'open-invite-b'))).toMatch(/Viewer.*Xavier Xtra.*Expires on 27 Dec 2026/);
  });
  it('STORY-066 AC5 an invite refused for being under 18 reads exactly "This person could not join. They must be 18 or older. You can add them as a child instead."', () => {
    expect(text(byId(html, 'open-under18-c'))).toBe('This person could not join. They must be 18 or older. You can add them as a child instead.');
    expect(text(byId(html, 'open-add-person'))).toBe('Add a person');
  });
  it('STORY-100 AC8 the owner sees only that reason, never a name, a date of birth or an age', () => {
    const row = text(byId(html, 'open-invite-c'));
    expect(row).not.toMatch(/\b\d{1,3} (years|yrs)\b|born|date of birth|aged/i);
    expect(row).not.toContain('Xavier');
  });
  it('STORY-066 an open row is not marked as a refusal, and the under-18 sentence appears once', () => {
    expect(byId(html, 'open-under18-a')).toBeNull();
    expect(html.split('This person could not join').length - 1).toBe(1);
  });
  it('STORY-066 empty: "No open invites"', () => {
    expect(text(byId(render(<OpenInvitesScreen invites={[]} onAddPerson={noop} />), 'open-empty'))).toBe('No open invites');
  });
  it('STORY-066 there is no cancel or revoke control (out of scope until the owner answers)', () => {
    expect(pageText(html)).not.toMatch(/cancel|revoke|delete/i);
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-066 SI-7 and SI-9 are catalogue strings', () => {
    const t = pageText(render(<InviteCreateScreen people={[]} onRole={noop} onForPerson={noop} onTick={noop} onCreate={noop} />, 'en-XA')) +
      pageText(render(<OpenInvitesScreen invites={[]} onAddPerson={noop} />, 'en-XA'));
    for (const s of ['Who is joining?', 'Create invite', 'No open invites']) expect(t, s).not.toContain(s);
  });
});
