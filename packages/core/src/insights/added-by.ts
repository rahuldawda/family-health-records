// S5-B9 (STORY-057 AC6): the "Added by" line of the report screen. Pure: the caller passes the words (a translate function over the catalogue) and the day.
export type Adder = { name: string } | { former: true } | { reader: true };
export type Say = (key: string, params?: Record<string, unknown>) => string;

export interface AddedByInput {
  adder: Adder;
  /** The name of the person the report is for. */
  person: string;
  /** The day the report was added, already formatted for the reader (the day in India), never the date of report. */
  addedOn: string;
}

/** "Added by Ravi for Asha on 14 Jun 2026"; "Added by a former member for ..." when the adder's account is gone; "Added by you for ..." when the reader is the adder. */
export function addedBy(i: AddedByInput, say: Say): string {
  const who = 'reader' in i.adder ? say('reports.addedBy.you') : 'former' in i.adder ? say('reports.addedBy.former') : i.adder.name;
  return say('reports.addedBy.line', { who, person: i.person, date: i.addedOn });
}

/** Who added it, from what the reader may see: the adder's account (null when deleted), the reader's own account id, and the names of the accounts the reader can see. */
export function adderOf(uploadedBy: string | null, readerAccountId: string, nameOfAccount: (accountId: string) => string | null): Adder {
  if (uploadedBy === null) return { former: true };
  if (uploadedBy === readerAccountId) return { reader: true };
  const name = nameOfAccount(uploadedBy);
  return name ? { name } : { former: true };
}
