// STORY-010 AC-4: the check screen asks about the same content when a deciding field is left or chosen, never per key, and Save waits for the answer.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all, type Found } from './helpers/flow-runner.ts';

const hoisted = vi.hoisted(() => ({ runner: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner: make } = await import('./helpers/flow-runner.ts');
  hoisted.runner = make();
  return { ...(await original<typeof import('react')>()), ...hoisted.runner.hooks };
});
vi.mock('react-i18next', async (original) => ({ ...(await original<typeof import('react-i18next')>()), useTranslation: () => ({ t: (k: string) => k }) }));

const { UploadReview } = await import('../src/upload/UploadReview.tsx');
const { contentAskOf, initialForm } = await import('@fhr/core');

const TODAY = '2026-12-23';
const suggestions = { type: 'lab_report', date: '2026-06-14', lab: 'City Lab', doctor: '', namedId: null };
const match = { ok: true as const, match: { lab: 'City Lab', date: '2026-06-14' } };
const none = { ok: true as const, match: null };
const byId = (node: unknown, id: string): Found | undefined => {
  if (Array.isArray(node)) return node.map((n) => byId(n, id)).find(Boolean);
  if (node === null || typeof node !== 'object') return undefined;
  const el = node as Found;
  return el.props?.['data-testid'] === id ? el : byId(el.props?.['children'], id);
};

const sameContent = vi.fn();
const onSave = vi.fn();
function screen(check: typeof match | typeof none | { ok: false }, extra: Record<string, unknown> = {}) {
  const of = contentAskOf(initialForm('asha', suggestions, TODAY, ['asha']), TODAY);
  const props = { person: 'Asha', result: { kind: 'made_smaller' as const, beforeBytes: 2, afterBytes: 1, keptPages: 1, removedPages: 0 }, online: true, saving: false, failed: false, onSave, onCancel: () => {}, onSkip: () => {}, duplicates: { ok: true as const, matches: [] }, suggestions, people: [{ id: 'asha', name: 'Asha' }], personId: 'asha', onlyId: null, today: TODAY, sameContent, firstContent: { of, check }, ...extra };
  const draw = () => hoisted.runner!.settle(UploadReview, props);
  const warning = async () => all(await draw(), 'RepeatWarning')[0]!.props;
  const el = async (id: string) => byId(await draw(), id)!.props;
  return { props, draw, warning, el };
}

beforeEach(() => { vi.stubGlobal('document', { querySelector: () => null }); hoisted.runner!.reset(); sameContent.mockReset().mockResolvedValue(match); onSave.mockReset(); });

describe('STORY-010 AC-4 web: the check screen', () => {
  it('STORY-010 opens with the warning found while reading, asks nothing again, and holds Save', async () => {
    const s = screen(match);
    expect((await s.warning())['view']).toMatchObject({ id: 'content', lab: 'City Lab', date: '2026-06-14' });
    (await s.el('upload-save'))['onClick']();
    expect(onSave).not.toHaveBeenCalled();
    expect(sameContent).not.toHaveBeenCalled();
  });
  it('STORY-010 typing the lab asks nothing; leaving the field asks, shows checking and holds Save', async () => {
    let answer!: (c: unknown) => void;
    sameContent.mockImplementation(() => new Promise((r) => { answer = r; }));
    const s = screen(none);
    (await s.el('upload-lab'))['onChange']({ target: { value: 'Other Lab' } });
    await s.draw();
    expect(sameContent).not.toHaveBeenCalled();
    (await s.el('upload-lab'))['onBlur']();
    expect(byId(await s.draw(), 'upload-repeat-checking')).toBeDefined();
    expect(sameContent).toHaveBeenCalledWith({ personId: 'asha', docType: 'lab_report', docDate: '2026-06-14', lab: 'Other Lab' });
    (await s.el('upload-save'))['onClick']();
    expect(onSave).not.toHaveBeenCalled();
    answer(match); await new Promise((r) => setTimeout(r, 0));
    expect((await s.warning())).toMatchObject({ view: { id: 'content' } });
    expect(byId(await s.draw(), 'upload-repeat-checking')).toBeUndefined();
  });
  it('STORY-010 a field changed and Save pressed before it was left: asked first, nothing saved', async () => {
    const s = screen(none);
    (await s.el('upload-lab'))['onChange']({ target: { value: 'Other Lab' } });
    (await s.el('upload-save'))['onClick']();
    expect(sameContent).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });
  it('STORY-010 a failed check says so and Save works', async () => {
    const s = screen({ ok: false });
    expect(await s.warning()).toMatchObject({ failed: true, view: null });
    (await s.el('upload-save'))['onClick']();
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('STORY-010 Calm: the lab read from the file is compared and still not saved', async () => {
    const s = screen(match, { look: 'calm' });
    expect((await s.warning())['view']).toMatchObject({ id: 'content' });
    (await s.warning())['onSaveAnyway']();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ lab: null }));
  });
});

/** Leave the lab field with a new name, with the check held open. */
async function changed(first: typeof match | typeof none = none) {
  let answer!: (c: unknown) => void;
  sameContent.mockImplementation(() => new Promise((r) => { answer = r; }));
  const s = screen(first);
  (await s.el('upload-lab'))['onChange']({ target: { value: 'Other Lab' } });
  (await s.el('upload-lab'))['onBlur']();
  return { ...s, answer: async (c: unknown) => { answer(c); await new Promise((r) => setTimeout(r, 0)); await s.draw(); await s.draw(); } };
}

describe('STORY-010 AC-4 web: one press on Save is enough', () => {
  it.each([['no repeat', none]])('STORY-010 pressed during the check, then %s: saved once, without a second press', async (_n, result) => {
    const s = await changed();
    (await s.el('upload-save'))['onClick']();
    expect((await s.el('upload-save'))['aria-busy']).toBe(true);
    (await s.el('upload-save'))['onClick']();
    expect(onSave).not.toHaveBeenCalled();
    await s.answer(result);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ lab: 'Other Lab' }));
  });
  it('STORY-010 pressed during the check, then a repeat: nothing saved, the warning shows', async () => {
    const s = await changed();
    (await s.el('upload-save'))['onClick']();
    await s.answer(match);
    expect(onSave).not.toHaveBeenCalled();
    expect((await s.warning())['view']).toMatchObject({ id: 'content' });
    expect((await s.el('upload-save'))['aria-busy']).toBeUndefined();
  });
  it('STORY-010 a field changed after the press drops it', async () => {
    const s = await changed();
    (await s.el('upload-save'))['onClick']();
    (await s.el('upload-lab'))['onChange']({ target: { value: 'Third Lab' } });
    await s.answer(none);
    expect(onSave).not.toHaveBeenCalled();
  });
  it('STORY-010 pressed during the check, then a failed check: nothing saved, the note shows, the second press saves', async () => {
    const s = await changed();
    (await s.el('upload-save'))['onClick']();
    await s.answer({ ok: false });
    expect(onSave).not.toHaveBeenCalled();
    expect((await s.warning())['failed']).toBe(true);
    (await s.el('upload-save'))['onClick']();
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it.each([['another report', { ok: true, match: { lab: 'Other Lab', date: '2026-06-14' } }], ['a failed check', { ok: false }]])('STORY-010 a kept "Save anyway" does not count for %s', async (_n, result) => {
    const s = await changed(match);
    (await s.warning())['onSaveAnyway']();
    await s.answer(result);
    expect(onSave).not.toHaveBeenCalled();
  });
  it('STORY-010 "Save anyway" with the lab retyped and not left: checked first, and another report is shown instead of saving', async () => {
    let answer!: (c: unknown) => void;
    sameContent.mockImplementation(() => new Promise((r) => { answer = r; }));
    const s = screen(match);
    (await s.el('upload-lab'))['onChange']({ target: { value: 'Other Lab' } });
    (await s.warning())['onSaveAnyway']();
    expect(sameContent).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
    answer({ ok: true, match: { lab: 'Other Lab', date: '2026-06-14' } }); await new Promise((r) => setTimeout(r, 0)); await s.draw(); await s.draw();
    expect(onSave).not.toHaveBeenCalled();
    (await s.warning())['onSaveAnyway']();
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('STORY-010 a warning on screen stays while its fields are checked again, and "Save anyway" pressed then is kept', async () => {
    const s = await changed(match);
    expect((await s.warning())['view']).toMatchObject({ id: 'content' });
    (await s.warning())['onSaveAnyway']();
    await s.answer(none);
    expect(onSave).toHaveBeenCalledTimes(1);
  });
  it('STORY-010 the room for the checking line is there before the check, and pressing a button does not leave a field being typed in', async () => {
    vi.stubGlobal('document', { querySelector: () => null, activeElement: { tagName: 'INPUT' } });
    const s = screen(none);
    expect(byId(await s.draw(), 'upload-check-room')).toBeDefined();
    expect(byId(await s.draw(), 'upload-repeat-checking')).toBeUndefined();
    for (const id of ['upload-save', 'upload-cancel']) {
      const preventDefault = vi.fn();
      (await s.el(id))['onMouseDown']({ preventDefault });
      expect(preventDefault, id).toHaveBeenCalled();
    }
  });
  it('STORY-010 STORY-009 with no field being typed in the press is left alone, and the pressed button takes the focus', async () => {
    const s = screen(match);
    for (const id of ['upload-save', 'upload-cancel']) {
      const preventDefault = vi.fn();
      (await s.el(id))['onMouseDown']({ preventDefault });
      expect(preventDefault, id).not.toHaveBeenCalled();
      const focus = vi.fn();
      (await s.el(id))['onClick']({ currentTarget: { focus } });
      expect(focus, id).toHaveBeenCalled();
    }
  });
});

/** Every place the words stand for a sighted person: the hidden sizer of the line's room is not one. */
const shown = (node: unknown): number => {
  if (typeof node === 'string') return node === 'upload.repeat.checking' ? 1 : 0;
  if (Array.isArray(node)) return node.reduce<number>((n, c) => n + shown(c), 0);
  if (node === null || typeof node !== 'object') return 0;
  const el = node as Found;
  return el.props?.['aria-hidden'] === 'true' ? 0 : shown(el.props?.['children']);
};

describe('STORY-010 AC-4 web: "Checking for repeats..." stands once', () => {
  it('STORY-010 while a press is kept the line says it, and the button does not say it again', async () => {
    const s = await changed();
    expect(shown(await s.draw())).toBe(1);
    (await s.el('upload-save'))['onClick']();
    expect(shown(await s.draw())).toBe(1);
    expect((await s.el('upload-save'))['aria-busy']).toBe(true);
  });
});
