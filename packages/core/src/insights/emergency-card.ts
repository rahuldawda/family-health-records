// STORY-050: the emergency card as data (S5-B2). Pure: no clock of its own, no platform, nothing logged, no card text in any answer.
// One card per person: blood group, allergies, conditions, medicines, and ONE emergency contact (name, relationship, phone) who is a third person and not a user of the app (docs/compliance/EMERGENCY_CONTACT.md):
// a contact needs the tick "I have told them" (`told`); the database sets the time of the tick. An empty field is empty, never guessed ("Not recorded" is the screens' word for it).

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'] as const;
export type BloodGroup = (typeof BLOOD_GROUPS)[number];

/** The seven fields a screen fills with "Not recorded" when empty. */
export const NOT_RECORDED_FIELDS = ['bloodGroup', 'allergies', 'conditions', 'medicines', 'contactName', 'contactRelationship', 'contactPhone'] as const;

/** The label of the contact, on screen and in the export. */
export const CONTACT_LABEL = 'Emergency contact (not a user of this app)';

export interface EmergencyCardInput {
  bloodGroup: BloodGroup | null;
  allergies: string[];
  conditions: string[];
  medicines: string[];
  contact: { name: string; relationship: string; phone: string; told: boolean };
}
export interface EmergencyCardRow {
  blood_group: BloodGroup | null; allergies: string[]; conditions: string[]; medicines: string[];
  contact_name: string | null; contact_relationship: string | null; contact_phone: string | null; contact_told_at: string | null;
}
export interface EmergencyCardErrors { bloodGroup?: 'blood_group_invalid'; phone?: 'phone_invalid'; contact?: 'contact_told_required' }
export type EmergencyCardValidation = { ok: true; value: EmergencyCardInput } | { ok: false; errors: EmergencyCardErrors };

export const emptyCard = (): EmergencyCardInput => ({ bloodGroup: null, allergies: [], conditions: [], medicines: [], contact: { name: '', relationship: '', phone: '', told: false } });

const isGroup = (v: unknown): v is BloodGroup => typeof v === 'string' && (BLOOD_GROUPS as readonly string[]).includes(v);
/** Digits with spaces, plus, minus and brackets, at least one digit, no letter (EC-3 "Enter a phone number"). */
const PHONE = /^[0-9 +()-]{1,20}$/; // 20 characters at most: the table refuses more (emergency_cards_contact_phone_format)
const isPhone = (s: string) => PHONE.test(s) && /[0-9]/.test(s);

/** Trims every text, drops empty list items, keeps the order, never guesses. All errors are reported together. A shape that is not a card fails without throwing. */
export function validateEmergencyCard(input: unknown): EmergencyCardValidation {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { ok: false, errors: {} };
  const src = input as Record<string, unknown>;
  const errors: EmergencyCardErrors = {};
  let shapeOk = true;
  let bloodGroup: BloodGroup | null = null;
  const bg = src.bloodGroup;
  if (bg === undefined || bg === null || bg === '') bloodGroup = null;
  else if (isGroup(bg)) bloodGroup = bg;
  else errors.bloodGroup = 'blood_group_invalid';
  const list = (v: unknown): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) { shapeOk = false; return []; }
    return (v as string[]).map((x) => x.trim()).filter((x) => x !== '');
  };
  const allergies = list(src.allergies); const conditions = list(src.conditions); const medicines = list(src.medicines);
  const c = src.contact === undefined ? {} : src.contact;
  let name = ''; let relationship = ''; let phone = ''; let told = false;
  if (typeof c !== 'object' || c === null || Array.isArray(c)) shapeOk = false;
  else {
    const ct = c as Record<string, unknown>;
    const text = (v: unknown): string => { if (v === undefined) return ''; if (typeof v !== 'string') { shapeOk = false; return ''; } return v.trim(); };
    name = text(ct.name); relationship = text(ct.relationship); phone = text(ct.phone); told = ct.told === true;
  }
  const hasContact = name !== '' || relationship !== '' || phone !== '';
  if (phone !== '' && !isPhone(phone)) errors.phone = 'phone_invalid';
  if (hasContact && !told) errors.contact = 'contact_told_required';
  if (!shapeOk || Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { bloodGroup, allergies, conditions, medicines, contact: { name, relationship, phone, told: hasContact ? told : false } } };
}

const orNull = (s: string): string | null => (s === '' ? null : s);

/** The row to save: an empty text is null; the tick is a time (`toldAt` keeps an earlier one, else `now`). No id, author or update time: the database sets those. */
export function cardToRow(value: EmergencyCardInput, o: { now: Date; toldAt?: string }): EmergencyCardRow {
  return {
    blood_group: value.bloodGroup, allergies: [...value.allergies], conditions: [...value.conditions], medicines: [...value.medicines],
    contact_name: orNull(value.contact.name), contact_relationship: orNull(value.contact.relationship), contact_phone: orNull(value.contact.phone),
    contact_told_at: value.contact.told ? (o.toldAt ?? o.now.toISOString()) : null,
  };
}

/** A row as a card; missing or wrongly typed parts read as the empty ones, never an invented blood group, never a throw. */
export function rowToCard(row: Partial<EmergencyCardRow> | null | undefined): EmergencyCardInput {
  const r = (row ?? {}) as Record<string, unknown>;
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  return {
    bloodGroup: isGroup(r.blood_group) ? r.blood_group : null,
    allergies: list(r.allergies), conditions: list(r.conditions), medicines: list(r.medicines),
    contact: { name: text(r.contact_name), relationship: text(r.contact_relationship), phone: text(r.contact_phone), told: typeof r.contact_told_at === 'string' },
  };
}

/**
 * The port the apps implement. `upsert` is NOT PostgREST's merge-duplicates (that would try to update profile_id, which has no update grant): it is INSERT for a new card and, when that answers 23505
 * (a card exists), PATCH by profile_id with the card columns; either way ONE saved card, and an error with the database code (42501 for a refusal). See docs/adr/ADR-003-addendum-slice5-emergency-card.md.
 */
export interface EmergencyCardPort {
  get(profileId: string): Promise<{ data: EmergencyCardRow | null; error: { code?: string } | null }>;
  /** `since`, the `updated_at` of the card the form started from (null: there was none): nothing is written over a card changed since, and the error code is `changed`. Left out: no such check. */
  upsert(profileId: string, row: EmergencyCardRow, since?: string | null): Promise<{ error: { code?: string } | null } | undefined>;
}
export type SaveResult =
  | { ok: true; card: EmergencyCardInput }
  | { ok: false; code: 'validation'; errors: EmergencyCardErrors }
  | { ok: false; code: 'offline' | 'not_allowed' | 'failed' | 'changed' };

/** One upsert, none when the card is invalid; the input is never changed; a failure answer carries a code and nothing of the card. */
export async function saveEmergencyCard(port: EmergencyCardPort, profileId: string, input: unknown, o: { now?: Date; since?: string | null } = {}): Promise<SaveResult> {
  const v = validateEmergencyCard(input);
  if (!v.ok) return { ok: false, code: 'validation', errors: v.errors };
  let answer: { error: { code?: string } | null } | undefined;
  const row = cardToRow(v.value, { now: o.now ?? new Date() });
  try { answer = await (o.since === undefined ? port.upsert(profileId, row) : port.upsert(profileId, row, o.since)); }
  catch (e) { return { ok: false, code: e instanceof TypeError ? 'offline' : 'failed' }; }
  if (!answer) return { ok: false, code: 'failed' };
  if (answer.error) return { ok: false, code: answer.error.code === '42501' ? 'not_allowed' : answer.error.code === 'changed' ? 'changed' : 'failed' };
  return { ok: true, card: v.value };
}

/** null when there is no card; an error is thrown (with no card text in it), never read as "no card yet". */
export async function loadEmergencyCard(port: EmergencyCardPort, profileId: string): Promise<EmergencyCardInput | null> {
  let answer: { data: EmergencyCardRow | null; error: { code?: string } | null };
  try { answer = await port.get(profileId); } catch { throw new Error('emergency_card_unavailable'); }
  if (answer.error) throw new Error('emergency_card_unavailable');
  return answer.data ? rowToCard(answer.data) : null;
}

export type ListKey = 'allergies' | 'conditions' | 'medicines';
/** The server's limit: at most 30 items to a list (security review of S5-B2). */
export const LIST_MAX_ITEMS = 30;
export type Typed = Record<ListKey, string>;

/** Adds the trimmed text to one list. Empty text changes nothing; a full list keeps the text out and says so (`full`). Never changes its inputs. */
export function addTyped(draft: EmergencyCardInput, key: ListKey, text: string): { draft: EmergencyCardInput; added: boolean; full: boolean } {
  const v = text.trim();
  if (v === '') return { draft, added: false, full: false };
  if (draft[key].length >= LIST_MAX_ITEMS) return { draft, added: false, full: true };
  return { draft: { ...draft, [key]: [...draft[key], v] }, added: true, full: false };
}

/** What Save sends: everything typed in a list box and not yet added is added first, so nothing typed is lost. If a list is full the text stays in its box (`stuck`) and the card must not be saved. */
export function foldTyped(draft: EmergencyCardInput, typed: Typed): { draft: EmergencyCardInput; left: Typed; stuck: ListKey[] } {
  let d = draft;
  const left: Typed = { allergies: '', conditions: '', medicines: '' };
  const stuck: ListKey[] = [];
  for (const key of ['allergies', 'conditions', 'medicines'] as const) {
    const r = addTyped(d, key, typed[key]);
    d = r.draft;
    if (r.full) { left[key] = typed[key]; stuck.push(key); }
  }
  return { draft: d, left, stuck };
}
