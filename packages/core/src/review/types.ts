// S5-A11: the shapes the review screens share. Health data lives only in memory while a screen shows it; nothing here stores or logs.
export type ValueStatus = 'pending' | 'auto_accepted' | 'confirmed' | 'rejected';

export interface ReviewValue {
  id: string;
  documentId: string | null;
  profileId: string;
  pageNo: number | null;
  /** x, y, width, height as fractions of the page. */
  bbox: number[] | null;
  rawText: string;
  markerCode: string | null;
  /** STORY-125: the test as printed, when the dictionary has none. Never with a `markerCode`. */
  ownTestName?: string | null;
  /** The test's name and the heading above the row, as printed, and the code for why the value waits (`doubtOf`). Null or absent: a value from before these were kept. */
  printedName?: string | null;
  printedHeading?: string | null;
  waitReason?: string | null;
  /** How the row's page was read: `text_layer` (the text of the file itself), `embedded_ocr` or `ocr` (a scan). Null or absent: not known, which counts as a scan. Only `ofReport` reads it. */
  textSource?: string | null;
  /** The sample the paper names for the row: a code of extraction/sample.ts. Null or absent: not known. */
  printedSample?: string | null;
  /** `textSource` is `text_layer`: the page's own text was read, not a scan of it. Absent: not known, which counts as a scan. */
  digital?: boolean;
  /** What a save must name, so that it never overwrites somebody else's. */
  version?: number;
  valueOriginal: string | null;
  unitOriginal: string | null;
  valueNormalised: number | null;
  unitNormalised: string | null;
  refRangeText: string | null;
  refLow: number | null;
  refHigh: number | null;
  flag: string | null;
  origin: string;
  status: ValueStatus;
}

export interface ReviewDoc { id: string; status: string; deletedAt: string | null; docDate: string | null; createdAt: string }

export type AnswerKind = 'matches' | 'notResult' | 'change' | 'unreadable';
export type Role = 'owner' | 'caregiver' | 'member' | 'viewer';

/** Who may check values: the owner and a caregiver for anyone, a member for their own person, nobody else (STORY-014 AC7; the server decides again). Fails closed. */
export function mayAnswerFor(role: Role | null | undefined, personId: string | null | undefined, ownPersonId: string | null | undefined): boolean {
  if (role === 'owner' || role === 'caregiver') return typeof personId === 'string' && personId !== '';
  if (role === 'member') return typeof personId === 'string' && personId !== '' && personId === ownPersonId;
  return false;
}
