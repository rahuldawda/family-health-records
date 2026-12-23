// STORY-051 (EMERGENCY-FORM-END sections 1 and 2) on Android: a Save that does not save takes the person to the reason, and the form under the notice can be saved from its end. The real form
// runs with plain hooks; refs get stand-in views, so what TalkBack is told and what the host is asked to scroll to can be read. Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyCard, type CardField, type EmergencyCardInput } from '@fhr/core';
import { scrollToShow } from '../src/emergency/scroll-to-show.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner>, focused: [] as string[], said: [] as string[] }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', TextInput: 'TextInput', Pressable: 'Pressable', useColorScheme: () => 'light',
  AccessibilityInfo: { sendAccessibilityEvent: (n: { name: string }) => { runner.focused.push(n.name); }, announceForAccessibility: (x: string) => { runner.said.push(x); } },
}));
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

type El = ReactElement<Record<string, any>>;
const walk = (n: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(n)) for (const x of n) walk(x, out);
  else if (isValidElement(n)) { out.push(n as El); walk((n as El).props['children'] as ReactNode, out); }
  return out;
};
const theirs: EmergencyCardInput = { ...emptyCard(), allergies: ['Theirs'] };
const both = { card: theirs, conflicts: ['allergies'] as CardField[] };
const mine = { card: theirs, conflicts: [] as CardField[] };
let props: Record<string, any>;
let saves: number;
let shown: (string | undefined)[][];
const attached = new Set<unknown>();
/** The form with its refs attached as React does it: when an element is first drawn, and before the effects run. */
function Attached(p: never) {
  const out = EditEmergencyCard(p);
  for (const e of walk(out)) {
    const ref = e.props['ref'];
    if (typeof ref === 'function' && !attached.has(ref)) { attached.add(ref); ref({ name: e.props['testID'] ?? 'notice-title' }); }
  }
  return out;
}
const draw = async () => walk((await runner.current!.settle(Attached, props as never)) as ReactNode);
const by = async (id: string) => (await draw()).find((e) => e.props['testID'] === id);
const press = async (id: string) => {
  const b = (await by(id))!;
  runner.focused.length = 0; runner.said.length = 0; shown = [];
  b.props['onPress']();
  return draw();
};
const answer = async (o: Record<string, unknown>) => { Object.assign(props, o); return draw(); };

beforeEach(() => {
  runner.current!.reset(); attached.clear();
  runner.focused.length = 0; runner.said.length = 0; saves = 0; shown = [];
  props = {
    card: emptyCard(), canEdit: true, editing: true, online: true, status: 'idle', onSeeNew() {}, onDiscardTyped() {}, onAdd() {}, onEdit() {}, onChange() {}, onCancel() {},
    onSave: () => { saves++; props = { ...props, status: 'saving', errors: undefined }; },
    onShow: (p: { from?: { name: string }; field: { name: string }; to?: { name: string } }) => { shown.push([p.from?.name, p.field.name, p.to?.name]); },
  };
});

describe('STORY-051 a Save that does not save takes the person to the reason (Android)', () => {
  it('STORY-051 under the notice, a wrong phone number: TalkBack goes to the phone field, hears the error once, and label and message are brought into view', async () => {
    props['changed'] = both;
    await press('ec-save-over');
    await answer({ status: 'idle', errors: { phone: 'invalid' } });
    await draw();
    expect(runner.focused).toEqual(['ec-input-contact-phone']);
    expect(runner.said).toEqual(['emergency.errorPhone']);
    expect(shown).toEqual([['ec-label-phone', 'ec-input-contact-phone', 'ec-error-phone']]);
  });
  it('STORY-051 pressing again with the same problem goes there again', async () => {
    for (const n of [1, 2]) {
      await press('ec-save');
      await answer({ status: 'idle', errors: { phone: 'invalid' } });
      expect(runner.focused, `press ${n}`).toHaveLength(1);
    }
  });
  it.each([
    ['bloodGroup', 'ec-bg-none', 'emergency.errorBloodGroup'],
    ['contact', 'ec-told', 'emergency.errorContact'],
  ])('STORY-051 %s (the blood group: its first row)', async (key, id, words) => {
    await press('ec-save');
    await answer({ status: 'idle', errors: { [key]: 'x' } });
    expect(runner.focused).toEqual([id]);
    expect(runner.said).toEqual([words]);
  });
  it('STORY-051 a full list with text still in its box: TalkBack goes to the box and nothing is sent', async () => {
    props['card'] = { ...emptyCard(), conditions: Array.from({ length: 30 }, (_, n) => `c${n}`) };
    props['typing'] = { allergies: '', conditions: 'one more', medicines: '' };
    await press('ec-save');
    expect(runner.focused).toEqual(['ec-input-condition']);
    expect(shown).toEqual([['ec-label-condition', 'ec-input-condition', 'ec-full-condition']]);
    expect(saves).toBe(0);
  });
  it.each([['failed', 'ec-save-failed'], ['unsure', 'ec-save-unsure']])('STORY-051 a save that ends %s, from the end button: TalkBack goes to the message', async (status, id) => {
    props['changed'] = mine;
    await press('ec-save-end');
    await answer({ status });
    expect(runner.focused).toEqual([id]);
    expect(shown).toEqual([[undefined, id, undefined]]);
  });
  it('STORY-051 without a press nothing takes focus', async () => {
    props['errors'] = { phone: 'invalid' };
    await draw();
    await answer({ status: 'failed' });
    expect(runner.focused).toEqual([]);
  });
});

describe('STORY-051 the end of the form while the notice shows (Android)', () => {
  const ids = async () => (await draw()).map((e) => e.props['testID']).filter(Boolean) as string[];
  it('STORY-051 only my parts changed: "Save my changes" above Cancel; it saves as the upper one does', async () => {
    props['changed'] = mine;
    const list = await ids();
    expect(list.indexOf('ec-save-end')).toBe(list.indexOf('ec-cancel') - 1);
    expect(list).not.toContain('ec-to-choices');
    await press('ec-save-end');
    expect(saves).toBe(1);
  });
  it('STORY-051 both changed the same part: "Go to the save choices" sends nothing; TalkBack and the scroll go to the notice', async () => {
    props['changed'] = both;
    const list = await ids();
    expect(list.indexOf('ec-to-choices')).toBe(list.indexOf('ec-cancel') - 1);
    expect(list).not.toContain('ec-save-end');
    await press('ec-to-choices');
    expect(saves).toBe(0);
    expect(runner.focused).toEqual(['notice-title']);
    expect(shown).toEqual([[undefined, 'notice-title', undefined]]);
  });
  it('STORY-051 offline: the end button is off like the others, and says why under it', async () => {
    Object.assign(props, { changed: mine, online: false });
    expect((await by('ec-save-end'))!.props['disabled']).toBe(true);
    const list = await ids();
    expect(list.indexOf('ec-offline-end')).toBe(list.indexOf('ec-save-end') + 1);
  });
  it('STORY-051 no notice: Save then Cancel, as before', async () => {
    const list = await ids();
    expect(list).not.toContain('ec-save-end');
    expect(list).not.toContain('ec-to-choices');
    expect(list.indexOf('ec-save')).toBe(list.indexOf('ec-cancel') - 1);
  });
});

describe('STORY-051 how far the form scrolls to show a field', () => {
  const view = { y: 100, height: 400 };
  const box = (y: number, height = 50) => ({ y, height });
  it('STORY-051 already in view: not at all', () => expect(scrollToShow(view, 900, box(150), box(200), box(260))).toBe(900));
  it('STORY-051 below: up to the end of the message, the label still in view', () => expect(scrollToShow(view, 900, box(480), box(530), box(590))).toBe(1040));
  it('STORY-051 above: down to the label', () => expect(scrollToShow(view, 900, box(20), box(70), box(130))).toBe(820));
  it('STORY-051 label, field and message do not fit: the field and the message win', () => expect(scrollToShow(view, 900, box(110), box(600), box(660))).toBe(1110));
  it('STORY-051 the message stands above the field (blood group)', () => expect(scrollToShow(view, 900, box(20), box(130), box(80))).toBe(820));
  it('STORY-051 never before the start of the form', () => expect(scrollToShow(view, 10, box(20), box(70), undefined)).toBe(0));
});
