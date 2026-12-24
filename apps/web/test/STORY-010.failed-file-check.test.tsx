// STORY-010 AC-4 and STORY-009 (qa-lead, 24 Dec 2026), web: the same-file check failed but the same content was found: the content warning is shown, not "could not check", and Save waits. Synthetic only.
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

describe('STORY-010 a failed same-file check does not hide a content match (web)', () => {
  it('STORY-010 AC-4 shows the content warning, not "could not check", and saves nothing on Save', async () => {
    const s = screen(match, { duplicates: { ok: false as const } });
    expect(await s.warning()).toMatchObject({ failed: false, view: { id: 'content', lab: 'City Lab', date: '2026-06-14' } });
    (await s.el('upload-save'))['onClick']();
    expect(onSave).not.toHaveBeenCalled();
  });
  it('STORY-009 with no content match the failed file check is still said, and Save works', async () => {
    const s = screen(none, { duplicates: { ok: false as const } });
    expect(await s.warning()).toMatchObject({ failed: true, view: null });
    (await s.el('upload-save'))['onClick']();
    expect(onSave).toHaveBeenCalledTimes(1);
  });
});
