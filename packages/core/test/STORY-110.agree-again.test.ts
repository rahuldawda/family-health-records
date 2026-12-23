// STORY-110 AC1 AC4 AC6 AC7 AC8 AC17: who is asked to agree again, who is told the app needs an update, and what happens when the check fails. Synthetic data only.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { agreeAgainDecision, createAgreeAgainCheck, createConsentFlow, createFamilyApi, parseConsentState, CONSENT_VERSIONS, type ConsentState, type ConsentTextState } from '../src/index.ts';

const t = (needsAgreement: boolean, appText: ConsentTextState['appText'] = 'current'): ConsentTextState => ({ needsAgreement, appText });
const state = (privacyNotice: ConsentTextState, familyVisibility: ConsentTextState, familyCanSee = true): ConsentState => ({ privacyNotice, familyVisibility, familyCanSee, withdrewBefore: false });
const WIRE = { family_can_see: true, privacy_notice: { needs_agreement: true, app_text: 'current' }, family_visibility: { needs_agreement: false, app_text: 'current' } };

describe('STORY-110 the rule', () => {
  it('STORY-110 AC6 nothing needs agreement: nothing is shown, whatever the app holds', () => {
    for (const app of ['current', 'older', 'unpublished'] as const) expect(agreeAgainDecision(state(t(false, app), t(false, app)))).toBe('none');
  });
  it('STORY-110 AC1 one changed text, and the app holds both current texts: ask', () => {
    expect(agreeAgainDecision(state(t(true), t(false)))).toBe('ask');
    expect(agreeAgainDecision(state(t(false), t(true)))).toBe('ask');
  });
  it('STORY-110 AC7 an older text in the app: it needs an update, also when the older one is the text that did not change', () => {
    expect(agreeAgainDecision(state(t(true, 'older'), t(false)))).toBe('update');
    expect(agreeAgainDecision(state(t(true), t(false, 'older')))).toBe('update');
  });
  it('STORY-110 AC8 a text in the app that is not published yet: nothing is asked', () => {
    expect(agreeAgainDecision(state(t(true, 'unpublished'), t(true)))).toBe('none');
  });
  it('STORY-110 AC17 the answer is read as sent; a missing family_can_see is false; anything else is a failed check', () => {
    expect(parseConsentState(WIRE)).toEqual(state(t(true), t(false)));
    expect(parseConsentState({ ...WIRE, family_can_see: undefined })?.familyCanSee).toBe(false);
    expect(parseConsentState({ ...WIRE, withdrew_before: true })?.withdrewBefore).toBe(true);
    for (const bad of [null, {}, { ...WIRE, privacy_notice: { needs_agreement: true } }, { message: 'error' }]) expect(parseConsentState(bad)).toBeNull();
  });
  it('STORY-110 AC4 "Not now" on each of the three screens closes without a result', () => {
    for (const steps of [0, 1, 2]) {
      const flow = createConsentFlow({ textVersions: CONSENT_VERSIONS });
      if (steps > 0) flow.next();
      if (steps > 1) { flow.setUnderstood(true); flow.agree(); }
      flow.notNow();
      expect([flow.step(), flow.result()]).toEqual(['closed', null]);
    }
  });
});

describe('STORY-110 AC1 the check fails', () => {
  afterEach(() => vi.useRealTimers());
  it('STORY-110 AC1 an error or a thrown read is a failed check: the app opens as before', async () => {
    expect(await createAgreeAgainCheck({ read: async () => null }).start()).toBeNull();
    expect(await createAgreeAgainCheck({ read: async () => { throw new Error('x'); } }).start()).toBeNull();
  });
  it('STORY-110 AC1 no answer within the time limit is a failed check', async () => {
    vi.useFakeTimers();
    const asked = createAgreeAgainCheck({ read: () => new Promise(() => {}) }).start();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await asked).toBeNull();
  });
  it('STORY-110 AC1 after a failure it checks again, at most once a minute, and then says to ask', async () => {
    let clock = 0;
    const answers: (ConsentState | null)[] = [null, null, state(t(true), t(false))];
    const read = vi.fn(async () => answers.shift() ?? null);
    const check = createAgreeAgainCheck({ read, now: () => clock });
    await check.start();
    clock = 59_999; expect(await check.recheck()).toBeNull(); expect(read).toHaveBeenCalledTimes(1);
    clock = 60_000; expect(await check.recheck()).toBeNull(); expect(read).toHaveBeenCalledTimes(2);
    clock = 120_000; expect(await check.recheck()).toEqual({ decision: 'ask', familyCanSee: true, withdrewBefore: false });
    clock = 600_000; expect(await check.recheck()).toBeNull(); expect(read).toHaveBeenCalledTimes(3);
  });
  it('STORY-110 AC1 a check that succeeded is not made again when the app returns: a text published meanwhile waits for the next start', async () => {
    let clock = 0;
    const read = vi.fn(async () => state(t(false), t(false)));
    const check = createAgreeAgainCheck({ read, now: () => clock });
    await check.start();
    clock = 3_600_000; expect(await check.recheck()).toBeNull(); expect(read).toHaveBeenCalledTimes(1);
  });
});

describe('STORY-110 the read', () => {
  it('STORY-110 AC1 sends the two versions this build shows and nothing else, and reads a refusal as a failed check', async () => {
    const calls: { url: string; body: unknown }[] = [];
    let status = 200;
    const api = createFamilyApi({ url: 'https://x.example', publishableKey: 'k', fetchFn: (async (url: string, init: RequestInit) => { calls.push({ url, body: JSON.parse(String(init.body)) }); return new Response(JSON.stringify(WIRE), { status }); }) as typeof fetch });
    expect(await api.consentState('tk')).toEqual(state(t(true), t(false)));
    expect(calls[0]).toEqual({ url: 'https://x.example/rest/v1/rpc/my_consent_state', body: { p_privacy_text_version: CONSENT_VERSIONS.privacy_notice, p_family_text_version: CONSENT_VERSIONS.family_visibility } });
    status = 500;
    expect(await api.consentState('tk')).toBeNull();
  });
});

describe('STORY-110 AC7 a text that was replaced while the person read', () => {
  it('STORY-110 AC7 the save says consent_outdated, and it comes back as it is', async () => {
    const api = createFamilyApi({ url: 'https://x.example', publishableKey: 'k', fetchFn: (async () => new Response(JSON.stringify({ message: 'consent_outdated' }), { status: 400 })) as typeof fetch });
    expect(await api.recordConsentAgain('t', { privacyTextVersion: 'a', familyTextVersion: 'b' })).toEqual({ ok: false, code: 'consent_outdated' });
  });
});
