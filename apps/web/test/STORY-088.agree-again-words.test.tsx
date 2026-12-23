// STORY-088, LOST-ANSWERS section 7: agreeing again (after "Keep my account") is done signed in, so the four sign-in sentences are replaced. On the way in with an invite they stay.
// STORY-110: the signed-in person now agrees on three screens (the object `again`), so the ids and the last step are those of the STORY-110 design.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { all } from './helpers/flow-runner.ts';

const runner = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('./helpers/flow-runner.ts').flowRunner> }));
vi.mock('react', async (original) => {
  const { flowRunner } = await import('./helpers/flow-runner.ts');
  runner.current = flowRunner();
  return { ...(await original<typeof import('react')>()), ...runner.current.hooks };
});
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');

const base = { textVersions: { privacy_notice: 'v1', family_visibility: 'v1' }, memberCount: 2, onClosed: () => {}, onAcknowledged: () => {} };
const button = (tree: unknown, id: string) => all(tree, 'button').find((b) => b.props['data-testid'] === id)?.props ?? null;
const words = (tree: unknown) => all(tree, 'p').map((p) => p.props['children']);
const line = (tree: unknown, id: string) => all(tree, 'p').find((p) => p.props['data-testid'] === id)?.props ?? null;
/** What App gives the screen for a signed-in person who agrees again (STORY-110: three screens, "Continue" on the third records). */
const again = (o: Record<string, unknown> = {}) => ({ again: { familyCanSee: false, withdrewBefore: false, saving: false, error: null, online: true, onAgree: () => {}, newOwner: null, canDelete: false, focusRow: null, onFocused: () => {}, onDownload: () => {}, onDelete: () => {}, onEmergency: () => {}, ...o } });
async function lastStep(extra: Record<string, unknown>) {
  const show = () => runner.current!.settle(ConsentFlowScreen, { ...base, ...extra } as never);
  button(await show(), 'consent-next')!['onClick']();
  (all(await show(), 'input')[0]!.props['onChange'] as (e: unknown) => void)({ target: { checked: true } });
  button(await show(), 'consent-agree')!['onClick']();
  if (!('again' in extra)) button(await show(), 'consent-next')!['onClick']();
  return show();
}

beforeEach(() => runner.current!.reset());

describe('STORY-088 agreeing again, signed in', () => {
  it('STORY-088 says "Saving..." while it saves and nothing about Google', async () => {
    const tree = await lastStep(again({ saving: true }));
    expect(button(tree, 'consent-next')!['children']).toBe('disclaimer.saving');
    expect(words(tree)).not.toContain('consent.read.next');
  });
  it('STORY-088 refused or failed: "We could not save your answer"', async () => {
    const tree = await lastStep(again({ error: 'failed' }));
    expect(line(tree, 'consent-again-error')!['children']).toBe('disclaimer.saveFailed');
    expect(line(tree, 'consent-again-error')!['role']).toBe('alert');
    expect(words(tree)).not.toContain('signin.status.failed');
  });
  it('STORY-088 no answer: it may not be saved, as a status', async () => {
    const tree = await lastStep(again({ error: 'unsure' }));
    expect(line(tree, 'consent-save-unsure')!['children']).toBe('consent.saveUnsure');
    expect(line(tree, 'consent-save-unsure')!['role']).toBe('status');
    expect(words(tree)).not.toContain('signin.status.offline');
  });
  it('STORY-088 offline before the press: the button is off with "Needs a connection"', async () => {
    const sent = vi.fn();
    const tree = await lastStep(again({ online: false, onAgree: sent }));
    expect(words(tree)).toContain('family.needsConnection');
    expect(button(tree, 'consent-next')!['aria-disabled']).toBe(true);
    button(tree, 'consent-next')!['onClick']();
    expect(sent).not.toHaveBeenCalled();
  });
  it('STORY-088 on the way in with an invite the sign-in sentences stay', async () => {
    const tree = await lastStep({ error: 'offline' });
    expect(words(tree)).toContain('signin.status.offline');
    expect(words(tree)).toContain('consent.read.next');
  });
});
