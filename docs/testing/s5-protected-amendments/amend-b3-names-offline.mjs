#!/usr/bin/env node
// Amendment to PROTECTED S5-B3 tests (qa-lead, 21 Dec 2026), decision 2 of docs/testing/s5/S5-B3.md, agreed by security (728bec7) and compliance (3e3e968), team lead: the offline copy of a card also holds the
// person's `profile_name` and full `birth_date` (YYYY-MM-DD), so that the list and the card can show the name and the same exact age as online (an exact age matters for young children). The AGE is computed on the phone
// and never stored. Nothing else of the profile is stored.
//   sync(cards): each entry gains `profileName` and `birthDate` next to `profileId`; the row gains `profile_name` and `birth_date` (right after profile_id); read() answers { state: 'ok', profileName, birthDate, card, updatedAt, syncedAt }
//   and no `age`; a row whose name is missing, empty, not text or over 100 characters, or whose birth date is missing or not a real YYYY-MM-DD date, is damaged.
// The server side: the scoped function public.my_offline_emergency_cards() returns profile_name and birth_date too (twelve columns, `profiles.full_name` and `profiles.date_of_birth`), so it is the ONE source of what the phone keeps;
// STORY-051_offline_scope.test.sql pins the twelve columns, the values, and that they come only for the in-scope rows (plan 23 to 25).
// What changes on the phone side: the shared fake card (helpers/offline-fakes.ts) gets the two values; in STORY-051.emergency-cache.test.ts the allowed columns, the read-back, the written row, eight new damaged cases, the log-capture patterns
// (neither value may reach a log), and one new case (the values live in the card's row and leave with it). The checks that nothing else of the profile is stored are kept and widened (no age, no birth year).
//
//   node docs/testing/s5-protected-amendments/amend-b3-names-offline.mjs --check
//   node docs/testing/s5-protected-amendments/amend-b3-names-offline.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const check = process.argv.includes('--check');
const jobs = [
  { file: 'backend/supabase/tests/STORY-051_offline_scope.test.sql', edits: [
    ["--   Columns, exactly: profile_id, blood_group,", "--   Columns, exactly: profile_id, profile_name, birth_date, blood_group,", 1],
    ["select plan(23);", "select plan(25);", 1],
    ["  array['profile_id', 'blood_group', 'allergies',", "  array['profile_id', 'profile_name', 'birth_date', 'blood_group', 'allergies',", 1],
    ["'STORY-051 R4 it returns exactly the card columns and the update time: no created_by, updated_by or created_at'", "'STORY-051 R4 it returns exactly the twelve columns: the card, the update time, and the name and birth date of the person (the phone keeps no age): no created_by, updated_by or created_at'", 1],
    ["'STORY-051 R4 and the time of the last update, for \"Last updated\"');\n",
     "'STORY-051 R4 and the time of the last update, for \"Last updated\"');\n"
     + "select is((select string_agg(profile_name || '|' || birth_date::text, ',' order by profile_id) from public.my_offline_emergency_cards()), 'Carol Caregiver|1980-05-02,Xavier Xtra|1950-03-12,Kavi Kid|2018-06-06', 'STORY-051 R4 the name and the full birth date come with each in-scope card (own, managed with live consent, approved child) and with no other: not the owner''s, the member''s, the viewer''s, the withdrawn adult''s or the unapproved child''s');\n"
     + "reset role; select set_config('request.jwt.claims', '', true);\nselect pg_temp.act(pg_temp.id('a1'));\n"
     + "select is((select string_agg(profile_name || '|' || birth_date::text, ',') from public.my_offline_emergency_cards()), 'Olive Owner|1975-04-01', 'STORY-051 R4 the owner, who can read every profile online, gets the name and birth date of their own card only');\n", 1],
  ] },
  { file: 'apps/mobile/test/helpers/offline-fakes.ts', edits: [
    ["  profileId, updatedAt: '2026-12-19T08:30:00.000Z',", "  profileId, profileName: 'Ravi Synthetic', birthDate: '1952-03-12', updatedAt: '2026-12-19T08:30:00.000Z',", 1],
  ] },
  { file: 'apps/mobile/test/STORY-051.emergency-cache.test.ts', edits: [
    ["the schema: two tables, emergency_cards and store_meta, with exactly the allowed columns; no profile name, no document, no value, no insurance, no other person'",
     "the schema: two tables, emergency_cards and store_meta, with exactly the allowed columns; of the profile only the name and the birth date, never an age or a birth year, no document, no value, no insurance, no other person'", 1],
    ["      emergency_cards: ['profile_id', 'blood_group',", "      emergency_cards: ['profile_id', 'profile_name', 'birth_date', 'blood_group',", 1],
    ["not.toMatch(/\\b(full_name|document|lab_value|insurance|email|date_of_birth)\\b/i);", "not.toMatch(/\\b(full_name|document|lab_value|insurance|email|date_of_birth|age|birth_year|dob|sex|relationship_label)\\b/i);", 1],
    ["the update time from the server, and no name'", "the update time from the server, the name and the birth date of the person, and no age'", 1],
    ["toMatchObject({ profile_id: 'p-own', blood_group: 'O+',", "toMatchObject({ profile_id: 'p-own', profile_name: 'Ravi Synthetic', birth_date: '1952-03-12', blood_group: 'O+',", 1],
    ["    expect(r).toEqual({ state: 'ok', updatedAt:", "    expect(r).not.toHaveProperty('age'); expect(r).toEqual({ state: 'ok', profileName: 'Ravi Synthetic', birthDate: '1952-03-12', updatedAt:", 1],
    ["    ['a blood group outside the list', { blood_group: 'Z+' }],",
     "    ['a blood group outside the list', { blood_group: 'Z+' }], ['no profile name', { profile_name: null }], ['an empty profile name', { profile_name: '' }], ['a profile name that is not text', { profile_name: 5 }],\n    ['a profile name of 101 characters', { profile_name: 'n'.repeat(101) }], ['no birth date', { birth_date: null }], ['a birth date that is not a date', { birth_date: 'yesterday' }],\n    ['a birth date that does not exist', { birth_date: '1952-13-40' }], ['a birth date with a time', { birth_date: '1952-03-12T00:00:00Z' }],", 1],
    ["Zebulon|70000|", "Zebulon|Ravi|1952|70000|", 4],
    ["    const b = await ready(); await b.store.remove('p-managed'); expect(await b.store.ids()).toEqual(['p-own']);\n  });\n",
     "    const b = await ready(); await b.store.remove('p-managed'); expect(await b.store.ids()).toEqual(['p-own']);\n  });\n"
     + "  it('STORY-051 R4.1 the name and the birth date live in the card\\'s row only: removing the card, or a sync without it, removes them with it, and no age is ever stored', async () => {\n"
     + "    const b = await ready(); expect([...b.cards.state.rows.values()].every((r) => r.profile_name === 'Ravi Synthetic' && r.birth_date === '1952-03-12' && !('age' in r))).toBe(true);\n"
     + "    await b.store.remove('p-managed'); expect([...b.cards.state.rows.keys()]).toEqual(['p-own']); await b.store.sync([] as never); expect(b.cards.state.rows.size).toBe(0);\n"
     + "    expect(await b.store.read('p-own')).toEqual({ state: 'none' });\n  });\n", 1],
  ] },
];

const problems = [];
const texts = jobs.map((j) => {
  const text = readFileSync(resolve(root, j.file), 'utf8');
  for (const [old, , n] of j.edits) { const found = text.split(old).length - 1; if (found !== n) problems.push(`${j.file}: expected the old text ${n} time(s), found ${found}: ${old.slice(0, 70)}`); }
  return text;
});
if (problems.length) { process.stderr.write(`${problems.join('\n')}\nNothing was changed.\n`); process.exit(1); }
if (check) { process.stdout.write('ok: every old text is found the expected number of times\n'); process.exit(0); }
jobs.forEach((j, i) => {
  let text = texts[i];
  for (const [old, neu] of j.edits) text = text.split(old).join(neu);
  writeFileSync(resolve(root, j.file), text);
  process.stdout.write(`amended ${j.file}\n`);
});
