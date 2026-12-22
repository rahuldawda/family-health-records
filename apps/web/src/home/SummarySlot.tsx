import { SummaryRegion } from '../summary/SummaryRegion.tsx';

/** S5-B8 (STORY-028): the Home slot for the values summary, "Out of range" then "Latest results". With no provider mounted it draws nothing (the S5-0b seam). `look` is Calm Home's. */
export function SummarySlot({ look = 'standard' }: { look?: 'standard' | 'calm' } = {}) {
  return <SummaryRegion look={look} />;
}
