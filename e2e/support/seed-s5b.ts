// Track B seeds (slices 5 and 6). S5-B3 (STORY-051, STORY-080): the emergency card flows of e2e/mobile. Every command wipes the synthetic data first (as seed-slice3.ts does) and needs the
// same environment (SUPABASE_DB_URL, STANDIN_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY). Cards are inserted as the table owner (the guard trigger then keeps the given values).
// Only invented values: names, phone numbers and medical entries here are not anyone's. The ids and names the flows need are printed as NAME=value lines (nothing else is printed).
//   node e2e/support/seed-s5b.ts seed-emergency-offline        owner, sister (caregiver), brother (caregiver). sister has her own card and manages MANAGED_ID (card); OTHER_ID is the owner's profile, with a card
//                                                              sister does not manage. Prints MANAGED_ID, OTHER_ID, OTHER_NAME. WHO is sister.
//   node e2e/support/seed-s5b.ts seed-emergency-alone          the owner alone, with a card (the single-card rule). WHO is owner.
//   node e2e/support/seed-s5b.ts seed-emergency-standard       owner, sister (member, card), brother (caregiver, card), Standard look. Prints PERSON_ID (sister's profile). WHO is brother.
//   node e2e/support/seed-s5b.ts seed-emergency-calm           as -standard, and brother chose the Calm look.
//   node e2e/support/seed-s5b.ts seed-emergency-two-accounts   owner, sister, brother; sister's card names a contact. Prints WHO_A, NAME_A, WHO_B.
import { pathToFileURL } from 'node:url';
import { IDS, psqlDb, resetSql, seedFamilySql, type Db } from './seed.ts';
import { ownerFamily, ownerIdentitySql, publishManagedTextsSql, managedAdultSql, S3 } from './seed-slice3.ts';

interface Card { blood: string; allergy: string; contact?: { name: string; relationship: string; phone: string } }

/** `profile` is a SQL expression for the profile id. */
const cardSql = (profile: string, c: Card) => `
  insert into public.emergency_cards (profile_id, blood_group, allergies, conditions, medicines, contact_name, contact_relationship, contact_phone, contact_told_at)
  values (${profile}, '${c.blood}', array['${c.allergy}'], array['Test condition'], array['Test medicine'],
          ${c.contact ? `'${c.contact.name}', '${c.contact.relationship}', '${c.contact.phone}', now()` : 'null, null, null, null'});`;
const ownProfile = (accountId: string) => `(select own_profile_id from public.memberships where account_id = '${accountId}')`;
const lit = (id: string) => `'${id}'`;

export async function run(cmd: string, db: Db): Promise<void> {
  if (cmd === 'seed-emergency-offline') {
    const f = await ownerFamily(db, true, 'caregiver');
    await db.exec(managedAdultSql(f.sister)); // "Raj Rao", managed by sister, S3.rajRao
    await db.exec(cardSql(lit(IDS.ownerProfile), { blood: 'A+', allergy: 'Test dust' }));
    await db.exec(cardSql(ownProfile(f.sister), { blood: 'O+', allergy: 'Test pollen' }));
    await db.exec(cardSql(lit(S3.rajRao), { blood: 'B+', allergy: 'Test nuts', contact: { name: 'Test Contact One', relationship: 'Son', phone: '+91 90000 00001' } }));
    console.log(`MANAGED_ID=${S3.rajRao}`);
    console.log(`OTHER_ID=${IDS.ownerProfile}`);
    console.log('OTHER_NAME=Olive Owner');
  } else if (cmd === 'seed-emergency-alone') {
    await db.exec(resetSql());
    await db.exec(seedFamilySql());
    await db.exec(publishManagedTextsSql());
    await db.exec(ownerIdentitySql());
    await db.exec(cardSql(lit(IDS.ownerProfile), { blood: 'A+', allergy: 'Test dust' }));
  } else if (cmd === 'seed-emergency-standard' || cmd === 'seed-emergency-calm') {
    const f = await ownerFamily(db, true, 'member');
    await db.exec(cardSql(ownProfile(f.sister), { blood: 'O+', allergy: 'Test pollen' }));
    await db.exec(cardSql(ownProfile(f.brother), { blood: 'AB+', allergy: 'Test grass' }));
    if (cmd === 'seed-emergency-calm') await db.exec(`update public.accounts set ui_mode = 'calm', ui_mode_chosen_at = now() where id = '${f.brother}'`);
    const rows = await db.rows(`select ${ownProfile(f.sister)}::text`);
    console.log(`PERSON_ID=${rows[0]![0]}`);
  } else if (cmd === 'seed-emergency-two-accounts') {
    const f = await ownerFamily(db, true, 'member');
    await db.exec(cardSql(ownProfile(f.sister), { blood: 'O+', allergy: 'Test pollen', contact: { name: 'Chandra Testcontact', relationship: 'Aunt', phone: '+91 90000 00002' } }));
    await db.exec(cardSql(ownProfile(f.brother), { blood: 'AB+', allergy: 'Test grass' }));
    console.log('WHO_A=sister');
    console.log('NAME_A=Chandra Testcontact');
    console.log('WHO_B=brother');
  } else {
    throw new Error('usage: seed-s5b.ts seed-emergency-offline | seed-emergency-alone | seed-emergency-standard | seed-emergency-calm | seed-emergency-two-accounts');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) { console.error('SUPABASE_DB_URL is not set'); process.exit(2); }
  run(process.argv[2] ?? '', psqlDb(url)).catch((e: unknown) => { console.error(e instanceof Error ? e.message : String(e)); process.exit(1); });
}
