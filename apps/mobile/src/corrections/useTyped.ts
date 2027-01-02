// STORY-134 (STORY-127 AC11): the values of a person that were typed in by hand, for the "Typed by hand" mark. A failed read shows no mark.
import { reviewApi } from '../review/api.ts';
import { useIds } from './use-ids.ts';

const read = (token: string) => reviewApi.typedIds(token).catch(() => null);
export const useTypedIds = (personId: string | null, token: () => Promise<string | null>, online: boolean): ReadonlySet<string> => useIds(read, personId, token, online).ids;
