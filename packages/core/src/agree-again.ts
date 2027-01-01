// STORY-110: whether a member is asked to agree again. The server says what still needs agreement and whether this build holds the current words (my_consent_state); this is the whole rule
// the apps follow with that answer, and when they ask again after a check that failed (AC1 "Check fails"). Nothing here records anything.

export interface ConsentTextState { needsAgreement: boolean; appText: 'current' | 'older' | 'unpublished' }
/** `withdrewBefore`: the person's earlier agreement was withdrawn ("Keep my account"), so nothing "changed" for them (design contract STORY-110, 5). Not the same as `familyCanSee` being false. */
export interface ConsentState { familyCanSee: boolean; withdrewBefore: boolean; privacyNotice: ConsentTextState; familyVisibility: ConsentTextState }
export type AgreeAgain = 'none' | 'ask' | 'update';
export interface AgreeAgainResult { decision: AgreeAgain; familyCanSee: boolean; withdrewBefore: boolean }

/** The number for "… people in your family can sign in to this app", or 0 when it is not known. Someone whose agreement does not stand reads only their own row, so their count says nothing. */
export function knownMemberCount(family: { ok: true; memberships: readonly unknown[] } | { ok: false } | null, state: { familyCanSee: boolean }): number {
  return state.familyCanSee && family?.ok ? family.memberships.length : 0;
}

function textState(j: unknown): ConsentTextState | null {
  if (typeof j !== 'object' || j === null) return null;
  const { needs_agreement: needs, app_text: app } = j as Record<string, unknown>;
  return typeof needs === 'boolean' && (app === 'current' || app === 'older' || app === 'unpublished') ? { needsAgreement: needs, appText: app } : null;
}
/** The answer of `my_consent_state`, or null when it is not one (a failed check). A missing `family_can_see` is false (AC17). */
export function parseConsentState(j: unknown): ConsentState | null {
  if (typeof j !== 'object' || j === null) return null;
  const o = j as Record<string, unknown>;
  const privacyNotice = textState(o.privacy_notice);
  const familyVisibility = textState(o.family_visibility);
  return privacyNotice && familyVisibility ? { familyCanSee: o.family_can_see === true, withdrewBefore: o.withdrew_before === true, privacyNotice, familyVisibility } : null;
}

/** AC6 to AC8: nothing to agree to, nothing is shown; both texts current, ask; an older text in the app, it needs an update; a text that is not published yet, wait. */
export function agreeAgainDecision(s: ConsentState): AgreeAgain {
  const texts = [s.privacyNotice, s.familyVisibility];
  if (!texts.some((t) => t.needsAgreement)) return 'none';
  if (texts.every((t) => t.appText === 'current')) return 'ask';
  return texts.some((t) => t.appText === 'older') ? 'update' : 'none';
}

export const CONSENT_CHECK_TIMEOUT_MS = 10_000;
export const CONSENT_RECHECK_GAP_MS = 60_000;

/**
 * One per sign-in. `start` is the check at app start: null means it failed (an error, or no answer within the time limit), and the app opens as it does offline. `recheck` is called when the app
 * returns to the front or the connection returns: it asks again only after a failed check, at most once a minute, and answers null when there is nothing new to say. The app decides when the screen
 * may be shown (never over an unfinished upload or form).
 */
export function createAgreeAgainCheck(o: { read: () => Promise<ConsentState | null>; now?: () => number; timeoutMs?: number; gapMs?: number }) {
  const now = o.now ?? Date.now;
  let failed = false;
  let running = false;
  let last = 0;
  async function check(): Promise<AgreeAgainResult | null> {
    running = true; last = now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const state = await Promise.race([
      Promise.resolve().then(o.read).catch(() => null),
      new Promise<null>((done) => { timer = setTimeout(() => done(null), o.timeoutMs ?? CONSENT_CHECK_TIMEOUT_MS); }),
    ]);
    clearTimeout(timer);
    running = false; failed = state === null;
    return state ? { decision: agreeAgainDecision(state), familyCanSee: state.familyCanSee, withdrewBefore: state.withdrewBefore } : null;
  }
  return {
    start: check,
    /** At once, without the gap: after the server refused a save because the texts changed. */
    recheckNow: check,
    async recheck(): Promise<AgreeAgainResult | null> {
      if (!failed || running || now() - last < (o.gapMs ?? CONSENT_RECHECK_GAP_MS)) return null;
      return check();
    },
  };
}
export type AgreeAgainCheck = ReturnType<typeof createAgreeAgainCheck>;
