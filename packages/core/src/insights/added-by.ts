// S5-B9 (STORY-057 AC-6): who added a report, as facts; both apps write the sentence from the catalogue. Pure. The result holds only these three facts (no hash, key or file name).
export type Adder = { kind: 'member'; name: string } | { kind: 'you' } | { kind: 'former' };

export interface AddedByInput {
  /** The account that added it; null when that account was deleted (STORY-088). */
  uploadedBy: string | null;
  readerId: string;
  /** Account id to display name, only for the accounts the reader can see. */
  names: Record<string, string>;
  personName: string;
  /** When it was added (an ISO instant). */
  createdAt: string;
}
export interface AddedBy { adder: Adder; person: string; /** 'YYYY-MM-DD', the day it was added in India. */ on: string }

const IST_OFFSET_MS = 330 * 60_000;
/** The day an instant falls on in India, 'YYYY-MM-DD'. An unreadable stamp gives ''. */
export function dayInIndia(iso: string): string {
  const n = Date.parse(iso);
  return Number.isNaN(n) ? '' : new Date(n + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** An adder the reader cannot look up is "former" (never an id); the reader as adder is "you". */
export function addedBy(i: AddedByInput): AddedBy {
  const name = i.uploadedBy !== null && Object.hasOwn(i.names, i.uploadedBy) ? i.names[i.uploadedBy] : undefined;
  const adder: Adder = i.uploadedBy === null ? { kind: 'former' } : i.uploadedBy === i.readerId ? { kind: 'you' } : name ? { kind: 'member', name } : { kind: 'former' };
  return { adder, person: i.personName, on: dayInIndia(i.createdAt) };
}
