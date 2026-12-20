import { useState } from 'react';
import type { UiMode } from '@fhr/core';

export interface LookPick { owner: object; visit: boolean; mode: UiMode | null }

/** The pick belongs to one sign-in (`owner`, the uiMode controller) and one visit to the Settings look page; any change of either drops it. */
export function reconcilePick(s: LookPick, owner: object, visit: boolean): LookPick {
  return s.owner === owner && s.visit === visit ? s : { owner, visit, mode: null };
}

/**
 * The look a person has picked on CM-1 but not saved yet (STORY-072). It is dropped in the same render when the sign-in changes or the Settings page is
 * left or entered, so the next person to sign in, or a reopened Settings page, never starts with an earlier choice already selected.
 */
export function useLookPick(owner: object, visit: boolean): readonly [UiMode | null, (mode: UiMode | null) => void] {
  const [stored, setStored] = useState<LookPick>({ owner, visit, mode: null });
  const s = reconcilePick(stored, owner, visit);
  if (s !== stored) setStored(s);
  return [s.mode, (mode) => setStored({ owner, visit, mode })];
}
