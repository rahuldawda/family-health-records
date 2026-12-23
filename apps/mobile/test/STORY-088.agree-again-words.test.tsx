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
vi.mock('react-native', async () => ({ ...(await import('./helpers/rn-stub-s4.tsx')).reactNativeStub, View: 'View', Pressable: 'Pressable', Text: 'Text' }));
vi.mock('react-native-safe-area-context', async () => (await import('./helpers/rn-stub-s4.tsx')).safeAreaStub);
const { ConsentFlowScreen } = await import('../src/ConsentFlowScreen.tsx');

const base = { textVersions: { privacy_notice: 'v1', family_visibility: 'v1' }, memberCount: 2, onClosed: () => {}, onAcknowledged: () => {}, onOpenPolicy: () => {} };
const button = (tree: unknown, id: string) => all(tree, 'Button').find((b) => b.props['testID'] === id)?.props ?? null;
const said = (tree: unknown) => [...all(tree, 'Body'), ...all(tree, 'Banner')].map((x) => x.props['children']);
const banner = (tree: unknown, id: string) => all(tree, 'Banner').find((b) => b.props['testID'] === id)?.props ?? null;
/** What App gives the screen for a signed-in person who agrees again (STORY-110: three screens, "Continue" on the third records). */
const again = (o: Record<string, unknown> = {}) => ({ again: { familyCanSee: false, withdrewBefore: false, saving: false, error: null, online: true, onAgree: () => {}, newOwner: null, canDelete: false, focusRow: null, onFocused: () => {}, onDownload: () => {}, onDelete: () => {}, onEmergency: () => {}, ...o } });
async function lastStep(extra: Record<string, unknown>) {
  const show = () => runner.current!.settle(ConsentFlowScreen, { ...base, ...extra } as never);
  button(await show(), 'consent-next')!['onPress']();
  all(await show(), 'Pressable')[0]!.props['onPress']();
  button(await show(), 'consent-agree')!['onPress']();
  if (!('again' in extra)) button(await show(), 'consent-next')!['onPress']();
  return show();
}

beforeEach(() => runner.current!.reset());

describe('STORY-088 agreeing again, signed in', () => {
  it('STORY-088 says "Saving..." while it saves and nothing about Google', async () => {
    const tree = await lastStep(again({ saving: true }));
    expect(button(tree, 'consent-next')!['label']).toBe('disclaimer.saving');
    expect(said(tree)).not.toContain('consent.read.next');
  });
  it('STORY-088 refused or failed: "We could not save your answer"', async () => {
    const tree = await lastStep(again({ error: 'failed' }));
    expect(banner(tree, 'consent-again-error')).toMatchObject({ children: 'disclaimer.saveFailed', error: true });
    expect(said(tree)).not.toContain('signin.status.failed');
  });
  it('STORY-088 no answer: it may not be saved, not as an error', async () => {
    const tree = await lastStep(again({ error: 'unsure' }));
    expect(banner(tree, 'consent-save-unsure')!['children']).toBe('consent.saveUnsure');
    expect(banner(tree, 'consent-save-unsure')!['error']).toBeFalsy();
    expect(said(tree)).not.toContain('signin.status.offline');
  });
  it('STORY-088 offline before the press: the button is off with "Needs a connection"', async () => {
    const tree = await lastStep(again({ online: false }));
    expect(said(tree)).toContain('family.needsConnection');
    expect(button(tree, 'consent-next')!['disabled']).toBe(true);
  });
  it('STORY-088 on the way in with an invite the sign-in sentences stay', async () => {
    const tree = await lastStep({ error: 'offline' });
    expect(said(tree)).toContain('signin.status.offline');
    expect(said(tree)).toContain('consent.read.next');
  });
});
