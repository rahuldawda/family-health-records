// Home's slot for Values to check (CM-3 region 5, STORY-013 AC8): the card when some of the Home person's values wait and some were checked. It draws nothing until its counts are known.
import type { FamilyApi, PersonChoiceController } from '@fhr/core';
import { ReviewCard } from '../review/ReviewCard.tsx';

export interface ValuesToCheckSlotProps { look?: 'standard' | 'calm'; line?: boolean; choice?: PersonChoiceController; token?: () => Promise<string | null>; online?: boolean; family?: FamilyApi; /** Told whose counts say there is no value, so Home claims nothing else. */ onEmptyFor?: (personId: string | null) => void; onAnswered?: (personId: string) => void }
export function ValuesToCheckSlot(p: ValuesToCheckSlotProps = {}) {
  if (!p.token || !p.choice) return null;
  return <ReviewCard look={p.look ?? 'standard'} line={p.line ?? false} choice={p.choice} token={p.token} online={p.online ?? true} family={p.family} onEmptyFor={p.onEmptyFor} onAnswered={p.onAnswered} />;
}
