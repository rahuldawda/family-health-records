// S5-A8: the one thing a suggester says when it fails or hits a limit is this code, with no data (security MUST 2.3). The app registers its logger once; the suggesters never import a logger, so they stay pure.
export type SuggestFailureHandler = (code: 'suggest.failed') => void;
let handler: SuggestFailureHandler | null = null;
export function onSuggestFailure(h: SuggestFailureHandler | null): void { handler = h; }
export const failed = (): void => { try { handler?.('suggest.failed'); } catch { /* the handler never breaks the answer */ } };
