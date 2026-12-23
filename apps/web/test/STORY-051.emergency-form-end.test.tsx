// STORY-051 (EMERGENCY-FORM-END sections 1 and 2): a Save that does not save takes the person to the reason, and the form under the notice can be saved from its end. The real form runs
// with plain hooks and a stand-in page that records focus and scrolling (the browser's own behaviour is in e2e/web/STORY-051-emergency-form-end.spec.ts). Synthetic data only.
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyCard, type CardField, type EmergencyCardInput } from '@fhr/core';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  runner.current = make();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { EditEmergencyCard } = await import('../src/emergency/EditEmergencyCard.tsx');

type El = ReactElement<Record<string, any>>;
const walk = (n: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(n)) for (const x of n) walk(x, out);
  else if (isValidElement(n)) { out.push(n as El); walk((n as El).props['children'] as ReactNode, out); }
  return out;
};

let focused: string[];
let scrolled: string[];
const node = (name: string) => ({ focus: () => { focused.push(name); }, scrollIntoView: () => { scrolled.push(name); } });
/** `[data-testid="x"]` is named x; any other selector keeps its own text. */
const page = { querySelector: (sel: string) => node(/^\[data-testid="(.*)"\]$/.exec(sel)?.[1] ?? sel) };

const theirs: EmergencyCardInput = { ...emptyCard(), allergies: ['Theirs'] };
const both = { card: theirs, conflicts: ['allergies'] as CardField[] };
const mine = { card: theirs, conflicts: [] as CardField[] };
let props: Record<string, any>;
let saves: number;
const attached = new Set<unknown>();
async function draw() {
  const tree = await runner.current!.settle(EditEmergencyCard as never, props as never);
  for (const e of walk(tree as ReactNode)) {
    const ref = e.props['ref'];
    // as React: a ref callback is called when its element is first drawn, not on every render
    if (typeof ref === 'function') { if (!attached.has(ref)) { attached.add(ref); ref(node(e.props['data-testid'] ?? 'notice-title')); } }
    else if (ref && typeof ref === 'object') ref.current = page;
  }
  return walk(tree as ReactNode);
}
const by = async (id: string) => (await draw()).find((e) => e.props['data-testid'] === id);
const press = async (id: string) => {
  const b = (await by(id))!;
  await new Promise((r) => setTimeout(r, 0));
  focused = []; scrolled = []; // what drawing the form itself focused is not this press
  if (b.props['type'] === 'submit') (await by('ec-form'))!.props['onSubmit']({ preventDefault() {} }); else b.props['onClick']();
  return draw();
};
const answer = async (o: Record<string, unknown>) => { Object.assign(props, o); return draw(); };

beforeEach(() => {
  runner.current!.reset();
  focused = []; scrolled = []; saves = 0; attached.clear();
  vi.stubGlobal('window', {});
  props = { card: emptyCard(), canEdit: true, editing: true, online: true, status: 'idle', onSeeNew() {}, onDiscardTyped() {}, onAdd() {}, onEdit() {}, onChange() {}, onCancel() {}, onSave: () => { saves++; props = { ...props, status: 'saving', errors: undefined }; } };
});

describe('STORY-051 a Save that does not save takes the person to the reason (web)', () => {
  it('STORY-051 under the notice, a wrong phone number: focus is on the phone field, with its label and message in view', async () => {
    props['changed'] = both;
    await press('ec-save-over');
    await answer({ status: 'idle', errors: { phone: 'invalid' } });
    expect(focused).toEqual(['ec-input-contact-phone']);
    expect(scrolled).toEqual(['label[for="ec-contact-phone"]', 'ec-error-phone', 'ec-input-contact-phone']);
  });
  it('STORY-051 pressing again with the same problem goes there again', async () => {
    for (const n of [1, 2]) {
      await press('ec-save');
      await answer({ status: 'idle', errors: { phone: 'invalid' } });
      expect(focused, `press ${n}`).toHaveLength(1);
    }
  });
  it.each([['bloodGroup', 'ec-input-blood-group'], ['contact', 'ec-told']])('STORY-051 %s', async (key, id) => {
    await press('ec-save');
    await answer({ status: 'idle', errors: { [key]: 'x' } });
    expect(focused).toEqual([id]);
  });
  it('STORY-051 a full list with text still in its box: focus is on the box, nothing is sent, and the box is marked invalid and described', async () => {
    props['card'] = { ...emptyCard(), conditions: Array.from({ length: 30 }, (_, n) => `c${n}`) };
    props['typing'] = { allergies: '', conditions: 'one more', medicines: '' };
    await press('ec-save');
    expect(focused).toEqual(['ec-input-condition']);
    expect(saves).toBe(0);
    expect((await by('ec-input-condition'))!.props).toMatchObject({ 'aria-invalid': true, 'aria-describedby': 'ec-full-condition' });
  });
  it('STORY-051 the "I have told them" error is read with the tick box', async () => {
    props['errors'] = { contact: 'x' };
    expect((await by('ec-told'))!.props).toMatchObject({ 'aria-invalid': true, 'aria-describedby': 'ec-told-question ec-error-contact' });
    expect((await by('ec-error-contact'))!.props['id']).toBe('ec-error-contact');
  });
  it.each([['failed', 'ec-save-failed'], ['unsure', 'ec-save-unsure']])('STORY-051 a save that ends %s, from the end button: focus is on the message', async (status, id) => {
    props['changed'] = mine;
    await press('ec-save-end');
    await answer({ status });
    expect(focused).toEqual([id]);
    expect((await by(id))!.props['tabIndex']).toBe(-1);
  });
  it('STORY-051 without a press nothing takes focus', async () => {
    props['errors'] = { phone: 'invalid' };
    await draw();
    await answer({ status: 'failed' });
    expect(focused).toEqual([]);
  });
});

describe('STORY-051 the end of the form while the notice shows (web)', () => {
  const ids = async () => (await draw()).map((e) => e.props['data-testid']).filter(Boolean) as string[];
  it('STORY-051 only my parts changed: the warning, then "Save my changes", above Cancel; it saves as the upper one does', async () => {
    props['changed'] = mine;
    const list = await ids();
    expect(list.indexOf('ec-save-end')).toBe(list.indexOf('ec-cancel') - 1);
    expect(list).not.toContain('ec-to-choices');
    expect((await by('ec-save-end'))!.props['aria-describedby']).toBe('ec-keep-warn-end');
    await press('ec-save-end');
    expect(saves).toBe(1);
  });
  it('STORY-051 both changed the same part: "Go to the save choices" sends nothing and goes to the notice', async () => {
    props['changed'] = both;
    const list = await ids();
    expect(list.indexOf('ec-to-choices')).toBe(list.indexOf('ec-cancel') - 1);
    expect(list).not.toContain('ec-save-end');
    await press('ec-to-choices');
    expect(saves).toBe(0);
    expect(focused).toEqual(['notice-title']);
    expect(scrolled).toEqual(['notice-title']);
  });
  it('STORY-051 offline: the end button is off like the others, and says why under it', async () => {
    Object.assign(props, { changed: mine, online: false });
    expect((await by('ec-save-end'))!.props['aria-disabled']).toBe(true);
    const list = await ids();
    expect(list.indexOf('ec-offline-end')).toBe(list.indexOf('ec-save-end') + 1);
    await press('ec-save-end');
    expect(saves).toBe(0);
  });
  it('STORY-051 no notice: Save then Cancel, as before', async () => {
    const list = await ids();
    expect(list).not.toContain('ec-save-end');
    expect(list).not.toContain('ec-to-choices');
    expect(list.indexOf('ec-save')).toBe(list.indexOf('ec-cancel') - 1);
  });
});
