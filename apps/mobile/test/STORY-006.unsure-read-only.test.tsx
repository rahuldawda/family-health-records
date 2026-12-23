// STORY-006 (LOST-ANSWERS section 4): while a save runs or got no answer, what was sent stays on the check screen: every field shows its value and stays reachable, and an edit attempt changes nothing on screen or in what Save sends.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({ runner: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  hoisted.runner = make();
  return { ...(await original<typeof import('react')>()), ...hoisted.runner.hooks, useContext: (c: { _currentValue: unknown }) => c._currentValue };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock('react-native', async () => (await import('./helpers/rn-stub.tsx')).reactNativeStub);
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub.tsx')).safeAreaStub);
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { ReviewField, TypeRows } = await import('../src/upload/ReviewParts.tsx');
const { color } = await import('@fhr/ui');
const c = color.light;
/** STORY-103 AC11 as the buttons draw it: pale 1.5px border, the grey fill when filled, never faded. */
const offBox = (filled: boolean) => ({ backgroundColor: filled ? c.surfaceContainerHigh : 'transparent', borderColor: c.outlineVariant, borderWidth: 1.5 });
const styleOf = (e: El) => Object.assign({}, ...[e.props['style']].flat());

type El = { type: any; props: Record<string, any> };
/** Every element in the tree, through children and footers. */
const walk = (n: unknown): El[] => (Array.isArray(n) ? n.flatMap(walk) : n && typeof n === 'object' ? [n as El, ...walk((n as El).props?.['children']), ...walk((n as El).props?.['footer'])] : []);
const onSave = vi.fn();
const base = { person: 'Asha', result: { kind: 'photo' as const, beforeBytes: 1, afterBytes: 1, keptPages: 1, removedPages: 0 }, online: true, saving: false, failed: false, onSave, onCancel: () => {},
  people: [{ id: 'asha', name: 'Asha' }, { id: 'ravi', name: 'Ravi' }], personId: 'asha', onlyId: null, today: '2026-12-23' };
const KNOWN = { type: 'lab_report', date: '2026-06-14', lab: 'Lab A', doctor: 'Dr. A', namedId: null };
const draw = async (o: Record<string, unknown>) => walk(await hoisted.runner!.settle(UploadReview, { ...base, suggestions: KNOWN, ...o } as never));
const by = (t: El[], id: string) => t.find((e) => e.props?.['testID'] === id);
const LOCKED = [['while the save runs', { saving: true }], ['after no answer', { unsure: true }]] as const;

beforeEach(() => { hoisted.runner!.reset(); onSave.mockReset(); });
const button = (t: El[], id: string) => by(t, id)!;
const save = (t: El[]) => button(t, 'upload-save').props['onPress']();

describe('STORY-006 the check screen is read-only until the outcome is known', () => {
  it.each(LOCKED)('STORY-006 Standard, %s: an edit changes nothing on screen and nothing in the request', async (_n, state) => {
    let t = await draw({});
    save(t);
    const sent = onSave.mock.calls[0]![0];
    t = await draw(state);
    for (const id of ['upload-date', 'upload-lab', 'upload-doctor']) { expect(by(t, id)!.props['locked']).toBe(true); by(t, id)!.props['onChangeText'](id === 'upload-date' ? '1 1 2020' : 'changed'); }
    for (const id of ['upload-person-change', 'upload-type-change']) { expect(button(t, id).props['disabled']).toBe(true); button(t, id).props['onPress'](); }
    t = await draw(state);
    expect(t.filter((e) => ['TypeSheet', 'PeopleSheet'].includes(e.type?.name))).toEqual([]);
    expect(['upload-date', 'upload-lab', 'upload-doctor'].map((id) => by(t, id)!.props['value'])).toEqual(['14 6 2026', 'Lab A', 'Dr. A']);
    t = await draw({});
    save(t);
    expect(onSave.mock.calls[1]![0]).toEqual(sent);
  });
  it.each(LOCKED)('STORY-006 Calm, %s: the type rows and the date cannot be changed', async (_n, state) => {
    const calm = { look: 'calm', suggestions: { ...KNOWN, type: null } };
    let t = await draw(calm);
    const rows = () => t.find((e) => e.type === TypeRows)!;
    rows().props['onPick']('bill');
    t = await draw(calm);
    t = await draw({ ...calm, ...state });
    expect(rows().props['off']).toBe(true);
    rows().props['onPick']('prescription');
    expect(button(t, 'upload-date-change').props['disabled']).toBe(true);
    button(t, 'upload-date-change').props['onPress']();
    t = await draw({ ...calm, ...state });
    expect(rows().props['chosen']).toBe('bill');
    expect(t.filter((e) => e.type?.name === 'CalmDateSheet')).toEqual([]);
  });
  it('STORY-006 while the sentence shows, TalkBack reads it with every control that is off', async () => {
    const t = await draw({ unsure: true });
    for (const id of ['upload-person-change', 'upload-type-change']) expect(button(t, id).props['hint']).toContain('upload.saveUnsure');
    for (const id of ['upload-date', 'upload-lab', 'upload-doctor']) expect(by(t, id)!.props['describedBy']).toBe('upload.saveUnsure');
    hoisted.runner!.reset(); // a new screen: the form is made once
    const calm = await draw({ unsure: true, look: 'calm', suggestions: { ...KNOWN, type: null } });
    expect(calm.find((e) => e.type === TypeRows)!.props['hint']).toBe('upload.saveUnsure');
    expect(button(calm, 'upload-date-change').props['hint']).toBe('upload.saveUnsure');
    for (const r of walk(TypeRows({ types: ['bill'], chosen: 'bill', onPick: () => {}, off: true, hint: 'why' })).filter((e) => typeof e.type === 'function')) expect((r.type(r.props) as El).props['accessibilityHint']).toBe('why');
  });
  it('STORY-006 a read-only field and type row stay reachable, are announced as disabled and do nothing', () => {
    const field = walk(ReviewField({ label: 'Lab', value: 'Lab A', onChangeText: () => {}, testID: 'f', suggestedId: 's', suggestedWord: null, locked: true })).find((e) => e.props['testID'] === 'f')!;
    expect(field.props).toMatchObject({ editable: false, accessibilityState: { disabled: true }, value: 'Lab A' });
    const pick = vi.fn();
    const rows = walk(TypeRows({ types: ['bill', 'other'], chosen: 'bill', onPick: pick, off: true })).filter((e) => typeof e.type === 'function');
    expect(rows).toHaveLength(2);
    for (const r of rows) { const drawn = r.type(r.props) as El; expect(drawn.props['accessibilityState']).toMatchObject({ disabled: true }); expect(drawn.props['onPress']).toBeUndefined(); }
    expect(pick).not.toHaveBeenCalled();
  });
  it('STORY-103 AC11 a field that is off looks off: pale border, words in onSurfaceVariant, full strength', () => {
    const field = (locked: boolean) => styleOf(walk(ReviewField({ label: 'Lab', value: 'Lab A', onChangeText: () => {}, testID: 'f', suggestedId: 's', suggestedWord: null, locked })).find((e) => e.props['testID'] === 'f')!);
    expect(field(true)).toMatchObject({ ...offBox(false), color: c.onSurfaceVariant });
    expect(field(true)['opacity']).toBeUndefined();
    expect(field(false)).toMatchObject({ color: c.onSurface, borderColor: c.outline, borderWidth: 2 });
  });
  it('STORY-103 AC11 a type row that is off looks off, in Calm too, and still shows which one is chosen', () => {
    const rows = walk(TypeRows({ types: ['bill', 'other'], chosen: 'bill', onPick: () => {}, off: true, icons: true })).filter((e) => typeof e.type === 'function');
    for (const [i, chosen] of [[0, true], [1, false]] as const) {
      const drawn = rows[i]!.type(rows[i]!.props) as El;
      expect(styleOf(drawn)).toMatchObject(offBox(chosen));
      expect(styleOf(drawn)['opacity']).toBeUndefined();
      const inside = walk(drawn.props['children']);
      expect(inside.filter((e) => e.props['children'] !== undefined).map((e) => styleOf(e)['color'])).toEqual([c.onSurfaceVariant, c.onSurfaceVariant]);
      const mark = inside.find((e) => e.props['children'] === undefined)!;
      expect(styleOf(mark)).toMatchObject({ borderColor: c.onSurfaceVariant, backgroundColor: chosen ? c.onSurfaceVariant : 'transparent' });
    }
  });
});
