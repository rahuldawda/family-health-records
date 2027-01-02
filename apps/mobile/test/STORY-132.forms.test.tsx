// STORY-132 (components.md section 13), Android: "Check before saving" shows who and what as two rows; "Edit card" stands in line with every page and has a Back that keeps what was typed; the card says the date of birth.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { cardToRow, clearEmergencyDrafts, emptyCard } from '@fhr/core';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t, i18n: {} }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', BackHandler: { addEventListener: () => ({ remove: () => {} }) }, useWindowDimensions: () => ({ width: 390, height: 844, scale: 1, fontScale: 1 }), AccessibilityInfo: { announceForAccessibility: () => {}, isScreenReaderEnabled: async () => false, setAccessibilityFocus: () => {} } };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => Object.fromEntries(['Svg', 'Path', 'Circle', 'Rect', 'G', 'Text', 'Line'].map((n) => [n, n])));
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { EmergencyFlow } = await import('../src/emergency/EmergencyFlow.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');

let tree: (Node | string)[] = [];
const no = () => {};
const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) as Record<string, unknown> : (s ?? {}) as Record<string, unknown>);
const has = (id: string) => byTestId(tree, id) !== null;
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const words = (id: string) => textOf(el(id).children).replace(/\s+/g, ' ').trim();
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const press = (id: string) => (el(id).props.onPress as (e?: unknown) => void)({});
beforeEach(() => { resetRender(); clearEmergencyDrafts(); });

describe('STORY-132 STORY-011 "Check before saving"', () => {
  const people = [{ id: 'ravi', name: 'Ravi Fixture' }, { id: 'asha', name: 'Asha Fixture' }];
  const page = (type: string | null) => <LookSizes calm={false}><UploadReview person="Ravi Fixture" result={{ kind: 'made_smaller', beforeBytes: 2_000_000, afterBytes: 1_000_000, keptPages: 2, removedPages: 0 }} online saving={false} failed={false} look="standard" onSave={no} onCancel={no} suggestions={{ type, date: '2026-03-14', lab: 'Example Diagnostics Lab', doctor: '', namedId: null } as never} people={people} personId="ravi" onlyId={null} today="2026-12-22" /></LookSizes>;
  it('STORY-132 STORY-011 who and what are two rows of at least 60; each opens its sheet as a whole, and "Suggested" stands on the row', async () => {
    tree = await renderSettled(page('lab_report'));
    for (const id of ['upload-person-change', 'upload-type-change']) { expect(flat(el(id).props.style).minHeight).toBe(60); expect(el(id).props.accessibilityRole).toBe('button'); }
    expect(words('upload-person-change')).toBe('For Ravi Fixture'); expect(words('upload-type-change')).toBe('Type Lab report Suggested');
    expect(el('upload-type-change').props).toMatchObject({ accessibilityLabel: 'Type, Lab report, Suggested', accessibilityHint: 'Change type' }); expect(el('upload-person-change').props.accessibilityHint).toBe('Change person');
    expect(textOf(tree)).not.toContain('Suggestions'); expect(textOf(tree).match(/Suggested/g)!.length, 'on every field that is').toBeGreaterThanOrEqual(3);
    press('upload-person-change'); tree = await renderSettled(page('lab_report')); expect(nodes(tree, (n) => n.type === 'Modal')).toHaveLength(1); expect(textOf(tree)).toContain('Asha Fixture');
  });
});

const ME = '00000000-0000-4000-8000-000000000001';
const card = { ...emptyCard(), bloodGroup: 'O+' as const, allergies: ['Penicillin', 'Latex'] };
const api = {
  loadFamilyRows: async () => ({ ok: true, memberships: [{ account_id: ME, group_id: 'g', role: 'owner', own_profile_id: 'p-a' }], profiles: [{ id: 'p-a', full_name: 'Asha Synthetic', date_of_birth: '1952-05-02', account_id: ME, managed_by: null, relationship: null, approved_at: null, group_id: 'g' }] }),
  emergencyCard: async () => ({ ok: true, row: { ...cardToRow(card, { now: new Date() }), updated_at: '2026-01-01T00:00:01Z' } }),
  offlineEmergencyCards: async () => ({ ok: true, cards: [] }),
} as never;
const store = { ids: async () => ['p-a'], sync: async () => true, read: async () => ({ state: 'ok', profileName: 'Asha Synthetic', birthDate: '1952-05-02', card, updatedAt: '2026-01-01T00:00:00Z' }) } as never;
const flow = (online: boolean) => <LookSizes calm={false}><EmergencyFlow {...({ api, store, token: async () => `x.${btoa(JSON.stringify({ sub: ME }))}.x`, online, look: 'standard', canOpen: async () => false, onCall: no, onExit: no } as object as Parameters<typeof EmergencyFlow>[0])} /></LookSizes>;
const settle = async (online: boolean) => { for (let i = 0; i < 4; i += 1) { tree = await renderSettled(flow(online)); await new Promise((r) => setTimeout(r, 0)); } };

describe('STORY-132 STORY-051 the emergency card says the date of birth', () => {
  it.each([['online', true], ['offline, from the copy on the phone', false]])('STORY-132 STORY-051 %s: "Born 2 May 1952" in place of the age', async (_w, online) => {
    await settle(online); expect(textOf(tree)).toContain('Born 2 May 1952'); expect(textOf(tree)).not.toMatch(/Age \d/);
  });
  it('STORY-132 Calm keeps the age; without a date of birth the age stays too', async () => {
    const view = (look: 'standard' | 'calm', born: string | null) => <LookSizes calm={look === 'calm'}><EmergencyCardView name="Asha Synthetic" age={74} born={born} look={look} entry="direct" card={card} updatedAt={null} status="online" canEdit={false} canDial={false} onCall={no} onEdit={no} onRetry={no} onCopyRetry={no} onBack={no} /></LookSizes>;
    tree = await renderSettled(view('calm', '1952-05-02')); expect(textOf(tree)).toContain('Age 74');
    resetRender(); tree = await renderSettled(view('standard', null)); expect(textOf(tree)).toContain('Age 74');
  });
});

describe('STORY-132 STORY-050 "Edit card"', () => {
  it('STORY-132 it begins 24 from the edge as every page; an item is 48 high, 32 stand above a heading, and "Remove" ends at the edge', async () => {
    await settle(true); press('ec-edit'); await settle(true);
    const form = nodes(tree, (n) => n.type === 'ScrollView')[0]!; expect(flat(form.props.contentContainerStyle).paddingHorizontal).toBe(24);
    expect(flat(el('ec-label-allergy').props.style)).toMatchObject({ marginTop: 32, marginBottom: 8 });
    const row = nodes(tree, (n) => n.children.some((x) => typeof x !== 'string' && x.props.testID === 'ec-remove-allergy-0'))[0]!;
    expect(flat(row.props.style).minHeight).toBe(48); expect(flat(el('ec-remove-allergy-0').props.style)).not.toHaveProperty('paddingHorizontal'); expect(flat(el('ec-remove-allergy-0').props.style)).toMatchObject({ paddingLeft: 12, minHeight: 48 });
  });
  it('STORY-132 STORY-051 its Back keeps what was typed, as the phone\'s own Back does; only "Cancel" drops it', async () => {
    await settle(true); press('ec-edit'); await settle(true);
    (el('ec-input-medicine').props.onChangeText as (v: string) => void)('Testomol'); await settle(true);
    press('ec-form-back'); await settle(true); expect(has('ec-form')).toBe(false); expect(has('ec-edit')).toBe(true);
    press('ec-edit'); await settle(true); expect(el('ec-input-medicine').props.value).toBe('Testomol');
    press('ec-cancel'); await settle(true); press('ec-edit'); await settle(true); expect(el('ec-input-medicine').props.value).toBe('');
  });
});
