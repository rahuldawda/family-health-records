// STORY-114: the values of a person that were corrected, for the "Corrected" mark.
import { correctionsApi } from './api.ts';
import { useIds, type MarkedIds } from './use-ids.ts';

const read = (token: string) => correctionsApi.correctedIds(token);
export const useCorrectedIds = (personId: string | null, token: () => Promise<string | null>, online: boolean): MarkedIds => useIds(read, personId, token, online);
