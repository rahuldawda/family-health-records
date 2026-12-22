// S5-B3, security R4.1: the store's tables and columns, exactly. One table for the saved emergency cards (keyed by profile_id) and one for the account the copy belongs to. Of the profile only the name and the full
// birth date (the offline card shows the same age as the online one; the age is computed on the phone and never stored); no document, value, insurance, other profile field or other person.

export const ALLOWED_COLUMNS = {
  emergency_cards: ['profile_id', 'profile_name', 'birth_date', 'blood_group', 'allergies', 'conditions', 'medicines', 'contact_name', 'contact_relationship', 'contact_phone', 'contact_told_at', 'updated_at', 'synced_at'],
  store_meta: ['account_id'],
} as const;

export const SCHEMA_SQL: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS emergency_cards (
    profile_id TEXT PRIMARY KEY NOT NULL,
    profile_name TEXT NOT NULL,
    birth_date TEXT NOT NULL,
    blood_group TEXT,
    allergies TEXT NOT NULL,
    conditions TEXT NOT NULL,
    medicines TEXT NOT NULL,
    contact_name TEXT,
    contact_relationship TEXT,
    contact_phone TEXT,
    contact_told_at TEXT,
    updated_at TEXT NOT NULL,
    synced_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS store_meta (
    account_id TEXT NOT NULL
  )`,
];
