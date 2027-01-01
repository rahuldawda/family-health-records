// STORY-133 (web): what is half typed in "Add a person" and in a row that could not be read is still there after another page was opened from the sidebar, until it is saved, given up or the person signs out. Made-up values.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Node } from './helpers/mini-render.ts';

const kept = vi.hoisted(() => ({ renderer: null as unknown as typeof import('./helpers/mini-render.ts') }));
vi.mock('react', async (original) => { kept.renderer = await import('./helpers/mini-render.ts'); return { ...(await original<typeof import('react')>()), ...kept.renderer.hooks, useId: () => 'id' }; });

vi.mock('react-i18next', async () => { const { createI18n } = await import('@fhr/i18n'); const { t } = createI18n({ locale: 'en-IN' }).instance; return { useTranslation: () => ({ t }) }; });
vi.stubGlobal('document', { addEventListener: () => {}, removeEventListener: () => {}, activeElement: null, title: '' });

const { AddPersonScreen } = await import('../src/AddPersonScreen.tsx');
const { UnreadableRow } = await import('../src/review/UnreadableRow.tsx');
const { clearFormDrafts } = await import('../src/form-drafts.ts');
const { clearKnownNames } = await import('../src/FamilyFlow.tsx');

type Tree = (Node | string)[];
const at = (tree: Tree, id: string): Node => kept.renderer.byTestId(tree, id)!;
const type = (n: Node, value: string) => { (n.props.onChange as (e: unknown) => void)({ target: { value } }); };
/** Another page was opened and this one comes back: everything the components held is gone. */
const leave = () => kept.renderer.resetRender();
beforeEach(() => { leave(); clearFormDrafts(); });

describe('STORY-133 "Add a person"', () => {
  const onBack = vi.fn();
  const draw = () => kept.renderer.renderSettled(<AddPersonScreen today="2026-12-19" onContinue={() => {}} onBack={onBack} />);
  const fill = async () => { type(at(await draw(), 'add-name'), 'Kiran Example'); type(at(await draw(), 'add-year'), '1950'); type(at(await draw(), 'add-relationship'), 'parent'); await draw(); };
  const shown = async () => { const tree = await draw(); return ['add-name', 'add-year', 'add-relationship'].map((id) => at(tree, id).props.value); };
  it('STORY-133 AC29 the name, the date and the relationship are still there after another page', async () => {
    await fill(); leave();
    expect(await shown()).toEqual(['Kiran Example', '1950', 'parent']);
  });
  it('STORY-133 AC29 "Back" gives it up, and every way out of the account forgets it', async () => {
    await fill();
    const buttons: Node[] = []; const find = (t: Tree) => { for (const n of t) if (typeof n !== 'string') { if (n.type === 'button') buttons.push(n); find(n.children); } };
    find(await draw()); (buttons.at(-1)!.props.onClick as () => void)(); expect(onBack).toHaveBeenCalledOnce();
    leave(); expect(await shown()).toEqual(['', '', '']);
    await fill(); clearKnownNames(); leave(); expect(await shown()).toEqual(['', '', '']);
  });
});

describe('STORY-133 a row that could not be read', () => {
  const change = vi.fn(async () => true);
  const store = { change, answer: vi.fn(), skip: vi.fn(), undo: vi.fn(), pauseSnackbar: vi.fn(), resumeSnackbar: vi.fn() };
  const state = { problem: null, saving: false, snackbar: null, lastFailed: false, progress: null, focusSeq: 0, focus: null };
  const pictures = { crop: async () => { throw new Error('none'); }, wholePage: async () => { throw new Error('none'); }, dispose: () => {} };
  const value = (id: string) => ({ id, documentId: null, profileId: 'p', pageNo: null, bbox: null, rawText: '', markerCode: null, valueOriginal: null, unitOriginal: null, status: 'pending', origin: 'parser' });
  const draw = (id = 'v1') => kept.renderer.renderSettled(<UnreadableRow state={state as never} store={store as never} pictures={pictures as never} value={value(id) as never} docDate={null} personName={null} forName="Kiran" canAnswer online wide={false} calm={false} footer={null} onBack={() => {}} />);
  const shown = async (id = 'v1') => { const tree = await draw(id); return ['unreadable-test', 'unreadable-value'].map((x) => at(tree, x).props.value); };
  const fill = async () => { type(at(await draw(), 'unreadable-test'), 'Hemoglobin'); type(at(await draw(), 'unreadable-value'), '12.1'); await draw(); };
  it('STORY-133 AC29 the test and the value are still there after another page, and only for that row', async () => {
    await fill(); leave();
    expect(await shown()).toEqual(['Hemoglobin', '12.1']); leave();
    expect(await shown('v2')).toEqual(['', '']);
  });
  it('STORY-133 AC29 once it is saved, or is no test result, nothing of it is kept', async () => {
    await fill();
    const option = at(await draw(), 'unreadable-test-option-HGB'); (option.props.onMouseDown as (e: unknown) => void)({ preventDefault: () => {} });
    (at(await draw(), 'unreadable-save').props.onClick as () => void)(); await draw();
    expect(change).toHaveBeenCalledOnce(); leave(); expect(await shown()).toEqual(['', '']);
  });
});
