// STORY-132 (the audit of the built app, part B), Android: small points, each measured: the four colours on one line, room in a button at large text, the lab and what is out of range on one line, a page without a frame round a frame,
// Back on the steps of adding a report, a comma that stays with its name, and icons in place of typed signs.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@fhr/i18n';
import { emptyCard } from '@fhr/core';
import { palettes } from '@fhr/ui';
import { byTestId, renderSettled, resetRender, textOf, type Node } from './helpers/mini-render.ts';

const win = vi.hoisted(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));
const i18n = createI18n({ locale: 'en-IN' });
vi.mock('react', async (load) => ({ ...(await load<typeof import('react')>()), ...(await import('./helpers/mini-render.ts')).hooks }));
vi.mock('react-i18next', async (load) => ({ ...(await load<typeof import('react-i18next')>()), useTranslation: () => ({ t: i18n.t, i18n: {} }) }));
vi.mock('react-native', async () => {
  const stub = (await import('./helpers/rn-stub-s4.tsx')).reactNativeStub as Record<string, unknown>;
  const plain: Record<string, unknown> = { View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', ScrollView: 'ScrollView', Modal: 'Modal', useWindowDimensions: () => win };
  return new Proxy(stub, { get: (t, k: string) => plain[k] ?? t[k], has: () => true });
});
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
vi.mock('react-native-svg', () => Object.fromEntries(['Svg', 'Path', 'Circle', 'Rect', 'G', 'Text', 'Line'].map((n) => [n, n])));
vi.mock('../src/pages/PageImage.tsx', () => ({ PageImage: 'PageImage' }));
const { AppearanceGroups } = await import('../src/AppearanceChoice.tsx');
const { EmergencyCard } = await import('../src/emergency/EmergencyCard.tsx');
const { EmergencyCardView } = await import('../src/emergency/EmergencyCardView.tsx');
const { IconLine } = await import('../src/reports/IconLine.tsx');
const { ReportRow } = await import('../src/reports/ReportRow.tsx');
const { UploadPages } = await import('../src/upload/UploadPages.tsx');
const { UploadRefused } = await import('../src/upload/UploadRefused.tsx');
const { Button, ScaleProvider } = await import('../src/kit.tsx');
const { LookSizes } = await import('../src/regular-sizes.tsx');

let tree: (Node | string)[] = [];
const no = () => {};
const draw = async (e: React.ReactElement, calm = false) => { resetRender(); tree = await renderSettled(<LookSizes calm={calm}><ScaleProvider scale={calm ? 'calm' : 'standard'}>{e}</ScaleProvider></LookSizes>); };
const flat = (s: unknown): Record<string, unknown> => (Array.isArray(s) ? Object.assign({}, ...s.map(flat)) as Record<string, unknown> : (s ?? {}) as Record<string, unknown>);
const el = (id: string): Node => { const n = byTestId(tree, id); if (!n) throw new Error(`no ${id}`); return n; };
const nodes = (list: (Node | string)[], f: (n: Node) => boolean): Node[] => list.flatMap((n) => (typeof n === 'string' ? [] : [...(f(n) ? [n] : []), ...nodes(n.children, f)]));
const parent = (id: string) => nodes(tree, (n) => n.children.some((x) => typeof x !== 'string' && x.props.testID === id))[0]!;
const words = (list: (Node | string)[]) => textOf(list).replace(/\s+/g, ' ').trim();
beforeEach(() => { win.width = 390; win.fontScale = 1; });

describe('STORY-132 small points of the audit', () => {
  it.each([390, 360, 320])('STORY-132 the four colours stand on one line at %i', async (width) => {
    win.width = width; await draw(<AppearanceGroups calm={false} />);
    const card = Number(flat(el('appearance-preview-green').props.style).width);
    expect(4 * (card + 12)).toBeLessThanOrEqual(width - 2 * (width >= 390 ? 24 : 16)); expect(card).toBeGreaterThan(50);
  });
  it('STORY-132 a button has 8 above and below its words, which a larger text needs; Calm is as it was', async () => {
    await draw(<Button kind="primary" testID="b" label="Save" onPress={no} />); expect(flat(el('b').props.style).paddingVertical).toBe(8);
    await draw(<Button kind="primary" testID="b" label="Save" onPress={no} />, true); expect(flat(el('b').props.style).paddingVertical).toBeUndefined();
  });
  it('STORY-132 a button that is switched off keeps its size, at every text size and as wide as its words, so nothing below it moves', async () => {
    const box = async (e: React.ReactElement) => { await draw(e); const s = flat(el('b').props.style); const line = Number(s.borderWidth ?? 0); return [Number(s.paddingVertical ?? 0) + line, Number(s.paddingHorizontal) + line, s.minHeight]; };
    for (const o of [{ kind: 'outlined' }, { kind: 'outlined', tight: true }, { kind: 'outlined', danger: true }, { kind: 'primary' }, { kind: 'primary', danger: true }, { kind: 'primary', google: true }, { kind: 'text' }, { kind: 'text', flush: true }] as const) {
      const button = (disabled: boolean) => <Button {...o} testID="b" label="Try again" disabled={disabled} onPress={no} />;
      expect(await box(button(true)), JSON.stringify(o)).toEqual(await box(button(false)));
    }
  });
  it('STORY-132 STORY-025 a report says its lab and what is out of range on one line', async () => {
    await draw(<ReportRow r={{ id: 'r', type: 'lab_report', documentDate: '2026-12-12', lab: 'Sample Path Labs', profileId: 'p', counts: { read: 9, checked: 9, waiting: 0, out: 6, outHigh: 4, outLow: 2, notDrawn: 0 }, handwritten: false } as never} person={null} showPerson={false} canCheck onOpen={no} />);
    expect(words(parent('reports-row-lab-r').children)).toBe('Sample Path Labs , 6 out of range'); expect(flat(parent('reports-row-lab-r').props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    expect(flat(el('reports-row-lab-r').props.style).flexShrink, 'a long name of a lab goes on in the next line and not out of the page').toBe(1);
  });
  it('STORY-132 STORY-006 a page to add has one fine line, its own; the words stand 8 under it', async () => {
    await draw(<UploadPages pages={[{ id: 'a', state: 'ready', src: 'file:///x' }] as never} openPage={null} privateDir="" onOpen={no} onDone={no} onCancel={no} onAddPage={no} onMoveEarlier={no} onMoveLater={no} onDelete={no} look="standard" />);
    expect(flat(el('upload-page-1').props.style)).toMatchObject({ borderWidth: 0, padding: 0 });
    const framed = nodes(el('upload-page-1').children, (n) => Number(flat(n.props.style).borderWidth) > 0).map((n) => flat(n.props.style)); expect(framed).toHaveLength(1); expect(framed[0]).toMatchObject({ borderWidth: 1, borderColor: palettes.green.light.edge, borderRadius: 4 });
    expect(nodes(el('upload-page-1').children, (n) => n.type === 'Text').map((n) => flat(n.props.style).marginTop)).toEqual([8]);
  });
  it('STORY-132 the steps of adding a report have Back at the top; Calm has only "Cancel"', async () => {
    const back = vi.fn(); const page = <UploadRefused reason="corrupt" onChooseAnother={no} onCancel={back} />;
    await draw(page); expect(el('upload-back').props.accessibilityLabel).toBe('Back'); (el('upload-back').props.onPress as () => void)(); expect(back).toHaveBeenCalledTimes(1);
    resetRender(); tree = await renderSettled(<LookSizes calm><UploadRefused look="calm" reason="corrupt" onChooseAnother={no} onCancel={back} /></LookSizes>); expect(byTestId(tree, 'upload-back')).toBeNull();
  });
  it('STORY-132 STORY-051 the comma between a contact and the relationship stays with the name', async () => {
    await draw(<EmergencyCard name="Asha Synthetic" about={null} calm={false} card={{ ...emptyCard(), bloodGroup: 'B+', contact: { name: 'Ravi Synthetic', relationship: 'daughter', phone: '+91 98765 43210', told: true } }} />);
    expect(words(parent('ec-contact-name').children)).toBe('Ravi Synthetic ,'); expect(words(el('ec-contact-relationship').children)).toBe('daughter');
    expect(el('ec-contact-relationship').props.accessibilityLabel).toBe('Relationship: daughter');
  });
  it('STORY-132 STORY-051 the large blood group stands 8 clear of the words above it, and the card stays as high; Calm as it was', async () => {
    const card = (calm: boolean) => <EmergencyCard name="Asha Synthetic" about={null} calm={calm} card={{ ...emptyCard(), bloodGroup: 'B+' }} />;
    await draw(card(false)); expect(flat(el('ec-blood-letters').props.style)).toEqual({ marginTop: 8, marginBottom: -8 });
    await draw(card(true), true); expect(flat(el('ec-blood-letters').props.style)).toEqual({});
  });
  it('STORY-132 a typed sign is an icon in the look and stays a sign in Calm', async () => {
    const line = <IconLine icon="i" name="info" style={{}}>Words</IconLine>;
    await draw(line); expect(words(tree)).toBe('Words'); expect(nodes(tree, (n) => n.type === 'Svg')).toHaveLength(1);
    await draw(line, true); expect(words(tree)).toBe('i Words'); expect(nodes(tree, (n) => n.type === 'Svg')).toEqual([]);
  });
  it('STORY-132 STORY-051 with large text "Edit" stands under "Emergency card" and not on it', async () => {
    const view = <EmergencyCardView name="Asha Synthetic" age={70} look="standard" entry="direct" card={{ ...emptyCard(), bloodGroup: 'B+' }} updatedAt={null} status="online" canEdit canDial={false} onCall={no} onEdit={no} onRetry={no} onCopyRetry={no} onBack={no} />;
    await draw(view); expect(flat(parent('ec-edit').props.style).flexWrap).toBe('nowrap');
    win.fontScale = 2; win.width = 320; await draw(view); expect(flat(parent('ec-edit').props.style).flexWrap).toBe('wrap'); expect(flat(el('ec-edit').props.style).marginLeft).toBe('auto');
  });
});
