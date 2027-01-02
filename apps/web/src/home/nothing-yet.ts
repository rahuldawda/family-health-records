import { useSummary } from '../summary/SummaryProvider.tsx';

/** The person Home shows has no report yet, as far as the results' own read says (STORY-133). */
export const useNothingYet = (): boolean => useSummary()?.view.kind === 'empty';
