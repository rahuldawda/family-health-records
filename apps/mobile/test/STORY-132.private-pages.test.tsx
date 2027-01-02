// STORY-132 (Android, drawings 16 to 19): your privacy, export, delete, consent, leave, withdraw consent and roles in the new look. Only the look is new: the words are the ones of the catalogue,
// every button keeps its id, and a person in Calm keeps the shapes they had.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const win = vi.hoisted(() => ({ width: 412, height: 915, scale: 1, fontScale: 1 }));
vi.mock('react', async (real) => {
  const { hooks } = await import('./helpers/mini-render.ts');
  const useReducer = (step: (s: unknown, a: unknown) => unknown, init: unknown) => { const [v, set] = hooks.useState(init) as [unknown, (f: (s: unknown) => unknown) => void]; return [v, (a: unknown) => set((was) => step(was, a))]; };
  return { ...(await real<typeof import('react')>()), ...hooks, useReducer };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: i18n.t }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', TouchableWithoutFeedback: 'Touchable', useWindowDimensions: () => win };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => ({ Svg: 'Svg', Path: 'Path' }));
const i18n = createI18n({ locale: 'en-IN' });
const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o);
const { CONSENT_VERSIONS } = await import('@fhr/core');
const { LookSizes } = await import('../src/regular-sizes.tsx');
const { ScaleProvider } = await import('../src/kit.tsx');
const { ConsentSettings } = await import('../src/ConsentSettings.tsx');
const { DeleteAccountScreen } = await import('../src/DeleteAccountScreen.tsx');
const { ExportScreen } = await import('../src/ExportScreen.tsx');
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');
const { WithdrawConsentScreen } = await import('../src/WithdrawConsentScreen.tsx');
const { LeaveScreen } = await import('../src/LeaveScreen.tsx');
const { RemoveMemberDialog } = await import('../src/RemoveMemberDialog.tsx');
const { PeopleAndRolesScreen } = await import('../src/PeopleAndRolesScreen.tsx');

const no = () => {};
let tree: (Node | string)[] = [];
const draw = async (el: React.ReactElement, calm = false) => { tree = await renderSettled(<LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{el}</ScaleProvider></LookSizes>); };
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const order = (ids: string[]) => nodes(tree, (n) => ids.includes(String(n.props.testID))).map((n) => n.props.testID);
const press = (id: string) => { const p = el(id).props; const on = (p.onPress ?? p.onPressOut) as ((e: unknown) => void) | undefined; if (!p.disabled) on?.({ nativeEvent: {} }); };
const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) as Record<string, unknown> : (s ?? {}) as Record<string, unknown>);
/** A filled button has a ground of its own; words have none. */
const ground = (id: string) => flat(el(id).props.style).backgroundColor;
const words = (id: string) => textOf(el(id).children).replace(/\s+/g, ' ').trim();
const inside = (outer: Node, id: string) => byTestId(outer.children, id) !== null;
beforeEach(() => { resetRender(); vi.useRealTimers(); win.fontScale = 1; win.width = 412; });

describe('STORY-132 Delete my account', () => {
  const on = { onDownloadFirst: no, onStart: no, onKeep: vi.fn(), onConfirm: vi.fn(), onConfirmLast: vi.fn(), onTransfer: no, onDone: no, onRetry: no };
  const page = (step: 'explain' | 'confirm' | 'confirm_last', calm = false) => draw(<DeleteAccountScreen {...on} step={step} page={t('privacy.title')} />, calm);
  beforeEach(() => { vi.clearAllMocks(); });

  it('STORY-132 STORY-088 every sentence of today is there without opening anything; "Keep my account" is the filled button and "Delete" is words', async () => {
    await page('explain');
    const all = textOf(tree);
    for (const k of ['title', 'body', 'b1', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']) expect(all).toContain(t(`del.${k}`));
    expect(order(['delete-download-first', 'delete-keep', 'delete-start'])).toEqual(['delete-download-first', 'delete-keep', 'delete-start']);
    expect(ground('delete-keep')).not.toBe('transparent'); expect(ground('delete-start')).toBe('transparent');
    expect(words('delete-start')).toBe('Delete');
    press('delete-back'); expect(on.onKeep).toHaveBeenCalledTimes(1);
  });
  it.each([['confirm', 'delete-confirm', 'del.confirmTitle'], ['confirm_last', 'delete-confirm-last', 'del.lastCheck']] as const)('STORY-132 STORY-088 the check "%s" is a sheet over the page: the question, keep first, and system Back keeps the account', async (step, yes, title) => {
    await page(step);
    const sheet = nodes(tree, (n) => n.type === 'Modal');
    expect(sheet).toHaveLength(1);
    expect(textOf(sheet[0]!.children)).toContain(t(title));
    expect(order(['delete-cancel', yes])).toEqual(['delete-cancel', yes]); expect(inside(sheet[0]!, yes)).toBe(true);
    expect(ground('delete-cancel')).not.toBe('transparent'); expect(ground(yes)).toBe('transparent');
    (sheet[0]!.props.onRequestClose as () => void)(); expect(on.onKeep).toHaveBeenCalledTimes(1);
  });
  it('STORY-132 STORY-088 a double tap on "Delete" cannot reach "Delete my account": the sheet takes a press only after a moment', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: 1_000_000 });
    await page('confirm');
    press('delete-confirm'); vi.setSystemTime(1_000_500); press('delete-confirm');
    expect(on.onConfirm).not.toHaveBeenCalled();
    vi.setSystemTime(1_000_700); press('delete-confirm');
    expect(on.onConfirm).toHaveBeenCalledTimes(1);
  });
  it('STORY-132 STORY-088 Calm keeps its pages: no sheet, outlined buttons', async () => {
    await page('confirm', true);
    expect(nodes(tree, (n) => n.type === 'Modal')).toHaveLength(0);
    expect(byTestId(tree, 'delete-back')).toBeNull(); expect(byTestId(tree, 'delete-start')).toBeNull();
    press('delete-confirm'); expect(on.onConfirm).toHaveBeenCalledTimes(1);
  });
});

describe('STORY-132 Your privacy and the export', () => {
  const settings = (calm = false) => draw(<ConsentSettings agreedAt="2026-11-03T10:00:00Z" policyVersion="v" role="owner" onOpenPolicy={no} onDownloadMine={no} onExportFamily={no} onDeleteAccount={no} onBack={no} />, calm);
  it('STORY-132 STORY-091 what opens a page is a row with a chevron; "Delete my account" stands at the end, in words', async () => {
    await settings();
    for (const id of ['consent-open-policy', 'export-mine', 'export-family']) expect(inside(el(id), 'row-chevron'), id).toBe(true);
    expect(ground('consent-delete-account')).toBe('transparent');
    expect(order(['consent-open-policy', 'export-mine', 'export-family', 'privacy-contact-not-set', 'consent-delete-account']).at(-1)).toBe('consent-delete-account');
    expect(el('settings-back').props).toMatchObject({ accessibilityLabel: 'Back', accessibilityHint: t('settings.title') });
    for (const k of ['privacy.complainBody', 'privacy.correct']) expect(textOf(tree)).toContain(t(k));
  });
  it('STORY-132 STORY-091 in Calm they stay buttons', async () => { await settings(true); expect(inside(el('export-mine'), 'row-chevron')).toBe(false); });
  it('STORY-132 STORY-087 while the file is made a line shows how far it is, and TalkBack hears only the numbers in words', async () => {
    await draw(<ExportScreen scope="mine" view={{ k: 'running', done: 5, total: 20 }} onStart={no} onBack={no} />);
    expect(words('export-progress')).toBe('Adding report 6 of 20');
    const bar = nodes(tree, (n) => flat(n.props.style).width === '25%');
    expect(bar).toHaveLength(1);
    const holder = nodes(tree, (n) => n.children.includes(bar[0]!))[0]!;
    expect(holder.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});

describe('STORY-132 STORY-091 the consent pages', () => {
  const join = (calm = false) => draw(<ConsentFlowScreen textVersions={CONSENT_VERSIONS} memberCount={4} onClosed={no} onAcknowledged={no} onOpenPolicy={no} />, calm);
  const second = async (calm = false) => { await join(calm); press('consent-next'); await join(calm); };
  it('STORY-132 STORY-091 the step is in words above the text, with the whole text of today', async () => {
    await join();
    expect(words('consent-step')).toBe('Step 1 of 4');
    for (const k of ['b1', 'b2', 'b3', 'b4', 'b5', 'why', 'promise', 'adults']) expect(words('consent-body')).toContain(t(`consent.what.${k}`));
  });
  it('STORY-132 STORY-091 no box is ticked for the person, the reason stands above "I agree", and the tick gives the button', async () => {
    await second();
    expect(el('consent-understood').props.accessibilityState).toEqual({ checked: false });
    expect(el('consent-agree').props.accessibilityState).toEqual({ disabled: true });
    expect(order(['consent-understood', 'consent-reason', 'consent-agree', 'consent-decline'])).toEqual(['consent-understood', 'consent-reason', 'consent-agree', 'consent-decline']);
    press('consent-understood'); await join();
    expect(el('consent-understood').props.accessibilityState).toEqual({ checked: true });
    expect(el('consent-agree').props.accessibilityState).toEqual({ disabled: false });
    expect(byTestId(tree, 'consent-reason')).toBeNull();
  });
  it('STORY-132 STORY-091 in large text the button stays close to the tick, so that it is on screen', async () => {
    win.fontScale = 2; win.width = 320; await second();
    expect(order(['consent-understood', 'consent-agree', 'consent-reason'])).toEqual(['consent-understood', 'consent-agree', 'consent-reason']);
  });
});

describe('STORY-132 leave, withdraw consent and roles', () => {
  const dates = { undoUntil: '2027-01-08T10:00:00Z', deleteBy: '2027-01-24T10:00:00Z', backupsGoneBy: '2027-01-31T10:00:00Z' };
  it('STORY-132 STORY-101 withdraw consent: "Cancel" is the filled button, "Withdraw consent" is words under it', async () => {
    await draw(<WithdrawConsentScreen name="Savita" kind="adult" dates={dates} hasOpenInvite={false} state="ready" onCancel={no} onConfirm={no} onDone={no} />);
    expect(order(['withdraw-cancel', 'withdraw-confirm'])).toEqual(['withdraw-cancel', 'withdraw-confirm']);
    expect(ground('withdraw-cancel')).not.toBe('transparent'); expect(ground('withdraw-confirm')).toBe('transparent');
  });
  it('STORY-132 STORY-069 remove somebody: the same', async () => {
    await draw(<RemoveMemberDialog name="Mohan" onCancel={no} onConfirm={no} />);
    expect(ground('remove-confirm-cancel')).not.toBe('transparent'); expect(ground('remove-confirm-yes')).toBe('transparent');
  });
  it('STORY-132 STORY-068 leave: no boxes in the look, two in Calm', async () => {
    const leave = <LeaveScreen isOwner={false} counts={{ goes: 2, stays: 1 }} status="form" onConfirm={no} onCancel={no} onTransfer={no} onCancelRequest={no} />;
    await draw(leave); expect(nodes(tree, (n) => n.props.testID === 'group')).toHaveLength(0);
    await draw(leave, true); expect(nodes(tree, (n) => n.props.testID === 'group')).toHaveLength(2);
  });
  it('STORY-132 STORY-062 roles: each person has initials that TalkBack skips, and the name and the role in words', async () => {
    await draw(<PeopleAndRolesScreen members={[{ id: 'o', name: 'Asha Rao', role: 'owner', isYou: true }, { id: 'm', name: 'Mohan Rao', role: 'viewer' }]} onOpen={no} onTransfer={no} />);
    const hidden = nodes(el('roles-member-m').children, (n) => n.props.importantForAccessibility === 'no-hide-descendants').map((n) => textOf(n.children).trim());
    expect(hidden).toContain('MR'); expect(words('roles-member-m')).toContain('Mohan Rao'); expect(words('roles-member-m')).toContain(t('consent.role.viewer.name'));
  });
});
