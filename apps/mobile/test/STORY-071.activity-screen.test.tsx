// STORY-071 AC1, AC4, AC5 (UI, mobile): the activity screen shows, newest first, who did what for whom and when; a deleted account is "Former member", the system is
// "System", a person the reader cannot see is never named. AC2 (paging) and AC3 (slice 4) are in the e2e files. Server render.
// Contract: apps/mobile/src/ActivityScreen.tsx, docs/testing/SLICE3_ACCEPTANCE.md section 6; copy: docs/design/mobile/secondary-screens.md SC-4 and STORY-071.
// Props: { entries, status?: 'idle'|'loading'|'error'|'offline', hasMore?, onLoadMore, onRetry }
// entry: { id, at (ISO timestamp), action ('join'|'invite'|'role_change'|'handover'|'purge'|...), actor: {kind:'member', name} | {kind:'former'} | {kind:'system'},
//          subject?: {name} | {hidden: true} | null, role?: 'caregiver'|'member'|'viewer'|'owner' }
// The names are looked up by the caller from what the reader can see at the time of reading (AC5); the screen only shows what it is given.
// Ids: activity-title (h1), activity-entry-<id>, activity-empty, activity-retry, activity-more, activity-footer.
import { renderToString } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { all, byId, pageText, text } from './helpers/html.ts';

vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { ActivityScreen } = await import('../src/ActivityScreen.tsx');


const render = (el: React.ReactElement, locale = 'en-IN') => renderToString(<I18nextProvider i18n={createI18n({ locale }).instance}>{el}</I18nextProvider>);
const noop = () => {};
type Entry = React.ComponentProps<typeof ActivityScreen>['entries'][number];
const member = (name: string) => ({ kind: 'member' as const, name });
const entries: Entry[] = [
  { id: 'e1', at: '2026-12-02T10:00:00Z', action: 'join', actor: member('Carol Caregiver') },
  { id: 'e2', at: '2026-12-20T09:30:00Z', action: 'role_change', actor: member('Olive Owner'), subject: { name: 'Mina Member' }, role: 'caregiver' },
  { id: 'e3', at: '2026-12-10T11:00:00Z', action: 'invite', actor: member('Olive Owner') },
  { id: 'e4', at: '2026-12-15T08:00:00Z', action: 'handover', actor: member('Xavier Xtra') },
];
const screen = (o: Record<string, unknown> = {}) => render(<ActivityScreen entries={entries} onLoadMore={noop} onRetry={noop} {...o} />);
const order = (html: string) => all(html, (e) => (e.attrs['data-testid'] ?? '').startsWith('activity-entry-')).map((e) => e.attrs['data-testid']!.replace('activity-entry-', ''));

describe('STORY-071 AC1 newest first, actor, action, person, date', () => {
  it('STORY-071 AC1 entries come newest first whatever order they are given in', () => {
    expect(order(screen())).toEqual(['e2', 'e4', 'e3', 'e1']);
  });
  it('STORY-071 AC1 "<actor> invited someone", with the date', () => {
    expect(text(byId(screen(), 'activity-entry-e3'))).toMatch(/^Olive Owner invited someone\b.*10 Dec 2026/);
  });
  it('STORY-071 AC1 "<name> joined", with the date', () => {
    expect(text(byId(screen(), 'activity-entry-e1'))).toMatch(/^Carol Caregiver joined\b.*2 Dec 2026/);
  });
  it('STORY-071 AC1 "<actor> made <name> a <role>", with the date', () => {
    expect(text(byId(screen(), 'activity-entry-e2'))).toMatch(/^Olive Owner made Mina Member an? caregiver\b.*20 Dec 2026/i);
  });
  it('STORY-071 AC1 "<name> took over their own profile", with the date', () => {
    expect(text(byId(screen(), 'activity-entry-e4'))).toMatch(/^Xavier Xtra took over their own profile\b.*15 Dec 2026/);
  });
  it('STORY-071 AC1 dates are written for people ("20 Dec 2026"), never as an ISO timestamp', () => {
    const t = pageText(screen());
    expect(t).not.toMatch(/2026-12-\d\d|T\d\d:\d\d/);
  });
  it('STORY-071 AC1 the page has one h1 "Activity" and shows no document wording in slice 3 (no "report", "Trash", "Doctor Mode")', () => {
    const html = screen();
    expect(byId(html, 'activity-title')?.attrs.role).toBe('heading');
    expect(text(byId(html, 'activity-title'))).toBe('Activity');
    expect(pageText(html)).not.toMatch(/\breport|\bTrash\b|Doctor Mode/);
  });
  it('STORY-071 AC1 entries are plain rows, not links (opening a document is slice 4)', () => {
    const html = screen();
    expect(all(html, (e) => ['a', 'button'].includes(e.tag) && (e.attrs['data-testid'] ?? '').startsWith('activity-entry-'))).toHaveLength(0);
  });
  it('STORY-071 a transfer shows as a role change to owner: "Olive Owner made Carol Caregiver an owner"', () => {
    const html = render(<ActivityScreen entries={[{ id: 't', at: '2026-12-21T09:00:00Z', action: 'role_change', actor: member('Olive Owner'), subject: { name: 'Carol Caregiver' }, role: 'owner' }]} onLoadMore={noop} onRetry={noop} />);
    expect(text(byId(html, 'activity-entry-t'))).toMatch(/^Olive Owner made Carol Caregiver an? owner\b/i);
  });
});

describe('STORY-071 AC4 a deleted account and the system', () => {
  it('STORY-071 AC4 an actor whose account was deleted shows "Former member"', () => {
    const html = render(<ActivityScreen entries={[{ id: 'f', at: '2026-12-03T10:00:00Z', action: 'join', actor: { kind: 'former' } }]} onLoadMore={noop} onRetry={noop} />);
    expect(text(byId(html, 'activity-entry-f'))).toMatch(/^Former member\b/);
    expect(pageText(html)).not.toMatch(/null|undefined/);
  });
  it('STORY-071 AC4 a null actor on a purge entry shows "System"', () => {
    const html = render(<ActivityScreen entries={[{ id: 's', at: '2026-12-03T10:00:00Z', action: 'purge', actor: { kind: 'system' } }]} onLoadMore={noop} onRetry={noop} />);
    expect(text(byId(html, 'activity-entry-s'))).toMatch(/^System\b/);
    expect(text(byId(html, 'activity-entry-s'))).not.toMatch(/Former member/);
  });
});

describe('STORY-071 AC5 a person the reader cannot see is never named', () => {
  const html = render(<ActivityScreen entries={[{ id: 'h', at: '2026-12-05T10:00:00Z', action: 'role_change', actor: member('Olive Owner'), subject: { hidden: true }, role: 'viewer' }]} onLoadMore={noop} onRetry={noop} />);
  it('STORY-071 AC5 the entry still appears, with a neutral word in the person\'s place', () => {
    const t = text(byId(html, 'activity-entry-h'));
    expect(t).toMatch(/^Olive Owner made \S+/);
    expect(t).not.toMatch(/null|undefined|\{\{|\[object/);
    expect(t).toMatch(/viewer/i);
  });
  it('STORY-071 AC5 and it is not a link', () => {
    expect(all(html, (e) => e.tag === 'a')).toHaveLength(0);
  });
});

describe('STORY-071 edge states', () => {
  it('STORY-071 empty: "No activity yet"', () => {
    expect(text(byId(render(<ActivityScreen entries={[]} onLoadMore={noop} onRetry={noop} />), 'activity-empty'))).toBe('No activity yet');
    expect(byId(screen(), 'activity-empty')).toBeNull();
  });
  it('STORY-071 a failed load shows a retry button and no stale entries', () => {
    const html = screen({ entries: [], status: 'error' });
    expect(text(byId(html, 'activity-retry'))).toMatch(/retry|try again/i);
    expect(byId(html, 'activity-empty')).toBeNull();
  });
  it('STORY-071 offline: "Activity is available when online" (the log is not cached)', () => {
    expect(pageText(screen({ entries: [], status: 'offline' }))).toContain('Activity is available when online');
  });
  it('STORY-071 AC2 more entries: a "load more" control only when the server has more', () => {
    expect(byId(screen({ hasMore: true }), 'activity-more')).not.toBeNull();
    expect(byId(screen({ hasMore: false }), 'activity-more')).toBeNull();
  });
  it('STORY-071 a closing line says older entries are removed after 12 months (OD-021)', () => {
    expect(text(byId(screen(), 'activity-footer'))).toBe('Older entries are removed after 12 months.');
  });
});

describe('STORY-093 pseudo-locale', () => {
  it('STORY-071 the sentences are catalogue strings: in en-XA none of the English verbs is left', () => {
    const t = pageText(render(<ActivityScreen entries={entries} onLoadMore={noop} onRetry={noop} />, 'en-XA'));
    for (const s of ['invited someone', 'joined', 'took over their own profile', 'No activity']) expect(t, s).not.toContain(s);
    expect(t).toContain('Olive Owner');
  });
});
