// STORY-006 (LOST-ANSWERS section 4): while a save runs or got no answer, what was sent stays on the check screen: every field shows its value and stays reachable, and an edit attempt changes nothing on screen or in what Save sends.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const hoisted = vi.hoisted(() => ({ runner: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  hoisted.runner = make();
  return { ...(await original<typeof import('react')>()), ...hoisted.runner.hooks };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));
const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { ReportDate } = await import('../src/upload/ReportDate.tsx');
const { TypeRows } = await import('../src/upload/ReviewSheets.tsx');

type El = { type: any; props: Record<string, any> };
/** Every element in the tree, through children and footers. */
const walk = (n: unknown): El[] => (Array.isArray(n) ? n.flatMap(walk) : n && typeof n === 'object' ? [n as El, ...walk((n as El).props?.['children']), ...walk((n as El).props?.['footer'])] : []);
const onSave = vi.fn();
const base = { person: 'Asha', result: { kind: 'photo' as const, beforeBytes: 1, afterBytes: 1, keptPages: 1, removedPages: 0 }, online: true, saving: false, failed: false, onSave, onCancel: () => {},
  people: [{ id: 'asha', name: 'Asha' }, { id: 'ravi', name: 'Ravi' }], personId: 'asha', onlyId: null, today: '2026-12-23' };
const KNOWN = { type: 'lab_report', date: '2026-06-14', lab: 'Lab A', doctor: 'Dr. A', namedId: null };
const draw = async (o: Record<string, unknown>) => walk(await hoisted.runner!.settle(UploadReview, { ...base, suggestions: KNOWN, ...o } as never));
const by = (t: El[], id: string) => t.find((e) => e.props?.['data-testid'] === id);
const LOCKED = [['while the save runs', { saving: true }], ['after no answer', { unsure: true }]] as const;

beforeEach(() => { hoisted.runner!.reset(); onSave.mockReset(); });

describe('STORY-006 the check screen is read-only until the outcome is known', () => {
  it.each(LOCKED)('STORY-006 Standard, %s: an edit changes nothing on screen and nothing in the request', async (_n, state) => {
    let t = await draw({});
    by(t, 'upload-save')!.props['onClick']();
    const sent = onSave.mock.calls[0]![0];
    t = await draw(state);
    const date = () => t.find((e) => e.type === ReportDate)!;
    expect(date().props['readOnly']).toBe(true);
    for (const id of ['upload-lab', 'upload-doctor']) { expect(by(t, id)!.props['readOnly']).toBe(true); by(t, id)!.props['onChange']({ target: { value: 'changed' } }); }
    date().props['onChange']({ day: '1', month: '1', year: '2020' });
    for (const id of ['upload-person-change', 'upload-type-change']) { expect(by(t, id)!.props['aria-disabled']).toBe(true); expect(by(t, id)!.props['disabled']).toBeUndefined(); by(t, id)!.props['onClick'](); }
    t = await draw(state);
    expect(t.filter((e) => ['TypeSheet', 'PeopleSheet'].includes(e.type?.name))).toEqual([]);
    expect(by(t, 'upload-lab')!.props['value']).toBe('Lab A');
    expect(by(t, 'upload-doctor')!.props['value']).toBe('Dr. A');
    expect(date().props['value']).toEqual({ day: '14', month: '6', year: '2026' });
    t = await draw({});
    by(t, 'upload-save')!.props['onClick']();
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
    expect(by(t, 'upload-date-change')!.props['aria-disabled']).toBe(true);
    by(t, 'upload-date-change')!.props['onClick']();
    t = await draw({ ...calm, ...state });
    expect(rows().props['chosen']).toBe('bill');
    expect(t.filter((e) => e.type?.name === 'CalmDateSheet')).toEqual([]);
  });
  it('STORY-006 while the sentence shows, it describes every control that is off', async () => {
    const t = await draw({ unsure: true });
    const off = t.filter((e) => e.props['aria-disabled'] === true || e.props['readOnly'] === true).filter((e) => e.props['data-testid'] !== 'upload-save' && typeof e.type === 'string');
    expect(off.map((e) => e.props['data-testid']).sort()).toEqual(['upload-doctor', 'upload-lab', 'upload-person-change', 'upload-type-change']);
    for (const e of off) expect(e.props['aria-describedby'].split(' ')).toContain('upload-save-unsure');
    expect(t.find((e) => e.type === ReportDate)!.props['describedBy']).toBe('upload-save-unsure');
    hoisted.runner!.reset(); // a new screen: the form is made once
    const calm = await draw({ unsure: true, look: 'calm', suggestions: { ...KNOWN, type: null } });
    expect(calm.find((e) => e.type === TypeRows)!.props['describedBy']).toBe('upload-save-unsure');
    expect(by(calm, 'upload-date-change')!.props['aria-describedby']).toBe('upload-save-unsure');
    for (const e of walk(ReportDate({ value: { day: '1', month: '2', year: '2026' }, onChange: () => {}, issue: null, readOnly: true, describedBy: 'why' })).filter((x) => x.type === 'input')) expect(e.props['aria-describedby']).toBe('why');
    for (const e of walk(TypeRows({ types: ['bill'], chosen: 'bill', onPick: () => {}, off: true, describedBy: 'why' })).filter((x) => x.type === 'button')) expect(e.props['aria-describedby']).toBe('why');
  });
  it('STORY-006 a read-only date box and type row stay reachable and do nothing', () => {
    const boxes = walk(ReportDate({ value: { day: '1', month: '2', year: '2026' }, onChange: () => {}, issue: null, readOnly: true }));
    const inner = boxes.filter((e) => e.type === 'input');
    expect(inner.map((e) => [e.props['readOnly'], e.props['disabled']])).toEqual([[true, undefined], [true, undefined], [true, undefined]]);
    const pick = vi.fn();
    const rows = walk(TypeRows({ types: ['bill', 'other'], chosen: 'bill', onPick: pick, off: true })).filter((e) => e.type === 'button');
    for (const r of rows) { expect(r.props['aria-disabled']).toBe(true); expect(r.props['disabled']).toBeUndefined(); r.props['onClick'](); }
    expect(rows).toHaveLength(2);
    expect(pick).not.toHaveBeenCalled();
  });
});

describe('STORY-103 AC11 what is off on the check screen looks off (web stylesheet)', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1]!.split(',').map((x) => x.trim()), body: m[2]! }));
  const decls = (selector: string): Record<string, string> => Object.assign({}, ...rules.filter((r) => r.selectors.includes(selector)).map((r) => Object.fromEntries(r.body.split(';').map((d) => d.split(/:(.*)/s).map((x) => x.trim())).filter((d) => d[0]))));
  const pale = { 'border-color': 'var(--color-outline-variant)', 'border-width': '1.5px' };
  it('STORY-103 AC11 a read-only field: pale border and words in the on-surface-variant colour, not faded', () => {
    expect(decls('.upload-page .field[readonly]')).toMatchObject({ ...pale, color: 'var(--color-on-surface-variant)' });
    expect(decls('.upload-page .field[readonly]')['opacity']).toBeUndefined();
  });
  it('STORY-103 AC11 a type row that is off, Calm included: the same colours, the chosen one on the grey fill with a grey mark', () => {
    expect(decls(".upload-row[aria-disabled='true']")).toMatchObject({ ...pale, color: 'var(--color-on-surface-variant)', background: 'transparent' });
    expect(decls(".upload-row--on[aria-disabled='true']")).toMatchObject({ background: 'var(--color-surface-container-high)' });
    expect(decls(".upload-row[aria-disabled='true'] .upload-radio")).toMatchObject({ 'border-color': 'var(--color-on-surface-variant)' });
    expect(decls(".upload-row[aria-disabled='true'] .upload-radio--on")).toMatchObject({ background: 'var(--color-on-surface-variant)' });
  });
});

