// Home's slot for Values to check (CM-3 region 5, STORY-013 AC8): the card when some of the Home person's values wait and some were checked. It draws nothing until its counts are known.
import type { FamilyApi, PersonChoiceController } from '@fhr/core';
import { ReviewCard } from '../review/ReviewCard.tsx';

export interface ValuesToCheckSlotProps { look?: 'standard' | 'calm'; choice?: PersonChoiceController; token?: () => Promise<string | null>; online?: boolean; family?: FamilyApi }
export function ValuesToCheckSlot(p: ValuesToCheckSlotProps = {}) {
  if (!p.token || !p.choice || !p.family) return null;
  return <ReviewCard look={p.look ?? 'standard'} choice={p.choice} token={p.token} online={p.online ?? true} family={p.family} />;
}
