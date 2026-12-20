// The four consent screens that run BEFORE Google sign-in (STORY-091 AC2, AC3; docs/design/mobile/consent.md CN-1..CN-4).
// In memory only: nothing is persisted, and "Not now" / "No, do not join" leave nothing behind. The result is the body part
// `redeem-invite` receives.
export type ConsentStep = 'what_we_keep' | 'family_visibility' | 'where_data_lives' | 'please_read' | 'done' | 'closed';
export interface ConsentTextVersions { privacy_notice: string; family_visibility: string }
export interface ConsentResult {
  privacy_notice: { text_version: string };
  family_visibility: { text_version: string };
}
const ORDER: ConsentStep[] = ['what_we_keep', 'family_visibility', 'where_data_lives', 'please_read'];

export function createConsentFlow(o: { textVersions: ConsentTextVersions }) {
  let step: ConsentStep = 'what_we_keep';
  let understood = false;
  let result: ConsentResult | null = null;

  const go = (s: ConsentStep) => { step = s; understood = false; };
  const open = () => step !== 'closed' && step !== 'done';
  const close = () => { step = 'closed'; understood = false; result = null; };

  return {
    step: (): ConsentStep => step,
    understood: () => understood,
    result: (): ConsentResult | null => result,
    next(): boolean {
      // The family-visibility screen can only be left through agree().
      if (!open() || step === 'family_visibility' || step === 'please_read') return false;
      go(ORDER[ORDER.indexOf(step) + 1]!);
      return true;
    },
    back(): boolean {
      const i = ORDER.indexOf(step);
      if (!open() || i <= 0) return false;
      go(ORDER[i - 1]!);
      return true;
    },
    setUnderstood(b: boolean) { if (step === 'family_visibility') understood = b; },
    agree(): boolean {
      if (step !== 'family_visibility' || !understood) return false;
      go('where_data_lives');
      return true;
    },
    notNow() { if (open()) close(); },
    decline() { if (open()) close(); },
    acknowledge(): boolean {
      if (step !== 'please_read') return false;
      step = 'done';
      result = {
        privacy_notice: { text_version: o.textVersions.privacy_notice },
        family_visibility: { text_version: o.textVersions.family_visibility },
      };
      return true;
    },
  };
}
export type ConsentFlow = ReturnType<typeof createConsentFlow>;
