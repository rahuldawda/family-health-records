import { useSyncExternalStore } from 'react';
import type { PersonChoiceController, PersonChoiceState } from '@fhr/core';

/** The shared "whose reports" state of the signed-in session (one controller per sign-in). */
export function usePersonChoice(choice: PersonChoiceController): PersonChoiceState {
  return useSyncExternalStore(choice.subscribe, choice.state, choice.state);
}

const none = () => () => {};
/** The same, for a host that may have no controller (a test or a screen outside the signed-in app): null then. */
export function useOptionalPersonChoice(choice: PersonChoiceController | undefined): PersonChoiceState | null {
  return useSyncExternalStore(choice ? choice.subscribe : none, () => (choice ? choice.state() : null), () => (choice ? choice.state() : null));
}
