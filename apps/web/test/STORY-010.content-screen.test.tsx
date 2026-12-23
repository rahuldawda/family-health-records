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
    expect((await s.warning())['checking']).toBe(true);
    expect(sameContent).toHaveBeenCalledWith({ personId: 'asha', docType: 'lab_report', docDate: '2026-06-14', lab: 'Other Lab' });
    (await s.el('upload-save'))['onClick']();
    expect(onSave).not.toHaveBeenCalled();
    answer(match); await new Promise((r) => setTimeout(r, 0));
    expect((await s.warning())).toMatchObject({ checking: false, view: { id: 'content' } });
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
