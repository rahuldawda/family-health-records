// Slice 3 integration helpers (qa-lead). They build real families through the real slice 2 flow (prepare-invite, Supabase Auth sign-in with
// a stand-in Google token, redeem-invite), so every Actor holds a genuine access token. Only the Google step is the stand-in (OD-019).
// People are synthetic; example.test is a reserved domain. Contract: docs/testing/SLICE3_ACCEPTANCE.md section 5.
import { randomUUID } from 'node:crypto';
import { fn, mint, prepare, randomToken, redeem, sha256hex, signIn } from './flow.ts';
import type { Db } from '../../../../../e2e/support/seed.ts';
import { sendSetup } from '../../../../../e2e/support/setup-retry.ts';

export interface Person { email: string; name: string; sub: string }
export const PEOPLE = {
  owner: { email: 'olive.owner@example.test', name: 'Olive Owner', sub: 'slice3-sub-owner' },
  carol: { email: 'carol.caregiver@example.test', name: 'Carol Caregiver', sub: 'slice3-sub-carol' },
  mina: { email: 'mina.member@example.test', name: 'Mina Member', sub: 'slice3-sub-mina' },
  vik: { email: 'vik.viewer@example.test', name: 'Vik Viewer', sub: 'slice3-sub-vik' },
  ola: { email: 'ola.owner@example.test', name: 'Ola Owner', sub: 'slice3-sub-ola' },
  max: { email: 'max.member@example.test', name: 'Max Member', sub: 'slice3-sub-max' },
  newbie: { email: 'nina.newcomer@example.test', name: 'Nina Newcomer', sub: 'slice3-sub-nina' },
} as const satisfies Record<string, Person>;

export interface Actor extends Person { userId: string; accessToken: string; refreshToken: string; groupId: string }
export const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const sqlLit = (s: string) => `'${s.replace(/'/g, "''")}'`;

async function finishSignIn(id: string, nonce: string) {
  const s = await signIn(id, nonce);
  if (s.status !== 200) throw new Error(`sign-in answered ${s.status}`);
  const j = (await s.json()) as { access_token: string; refresh_token: string; user: { id: string } };
  return { accessToken: j.access_token, refreshToken: j.refresh_token, userId: j.user.id };
}

let limiterDb: Db | null = null;
/** The whole join flow for one person and one raw invite token: prepare-invite, sign-in, redeem-invite. Throws on any failure. */
export async function joinWithToken(person: Person, token: string, groupId: string): Promise<Actor> {
  // prepare-invite allows 10 an hour per address and per subject and every test in a run shares one address: start each join from an empty counter table
  if (limiterDb) await limiterDb.exec('delete from public.rate_limit_hits');
  const nonce = randomToken();
  const id = await mint({ email: person.email, name: person.name, sub: person.sub, nonce: sha256hex(nonce) });
  const p = await sendSetup('prepare-invite', () => prepare(token, id, nonce));
  if (p.status !== 200) throw new Error(`prepare-invite answered ${p.status} for ${person.name}`);
  const s = await finishSignIn(id, nonce);
  const r = await sendSetup('redeem-invite', () => redeem(s.accessToken, token));
  if (r.status !== 200) throw new Error(`redeem-invite answered ${r.status} for ${person.name}`);
  return { ...person, userId: s.userId, accessToken: s.accessToken, refreshToken: s.refreshToken, groupId };
}

const insertInviteSql = (token: string, groupId: string, role: string, createdBy: string | null, claimProfile: string | null) => `
  insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at)
  values ('${groupId}', sha256(convert_to('${token}', 'UTF8')), '${role}', ${claimProfile ? `'${claimProfile}'` : 'null'}, ${createdBy ? `'${createdBy}'` : 'null'}, now() + interval '7 days');`;

/** A family whose founder joins through a bootstrap-style owner invite (the founder's own profile is pre-made, as the admin script does). */
export async function newFamily(db: Db, familyName: string, founder: Person): Promise<{ groupId: string; owner: Actor; founderProfileId: string }> {
  const groupId = randomUUID();
  const profileId = randomUUID();
  const token = randomToken();
  await db.exec(`insert into public.groups (id, name) values ('${groupId}', ${sqlLit(familyName)});
    insert into public.profiles (id, group_id, full_name) values ('${profileId}', '${groupId}', ${sqlLit(founder.name)});
    ${insertInviteSql(token, groupId, 'owner', null, profileId)}`);
  const owner = await joinWithToken(founder, token, groupId);
  return { groupId, owner, founderProfileId: profileId };
}

/** Invites one person into an existing family with a role (the owner is the inviter), and joins them for real. */
export async function addMember(db: Db, family: { groupId: string; owner: Actor }, person: Person, role: 'caregiver' | 'member' | 'viewer', claimProfile: string | null = null): Promise<Actor> {
  const token = randomToken();
  await db.exec(insertInviteSql(token, family.groupId, role, family.owner.userId, claimProfile));
  return joinWithToken(person, token, family.groupId);
}

/** From STORY-100 on an account sees nothing until it has confirmed an adult date of birth (accounts.age_confirmed_at). Before that migration the
 *  column is absent and this only sets the profile's date of birth, so the same tests run in PR 2 and later. */
export async function confirmAdult(db: Db, a: Pick<Actor, 'userId'>, dob = '1980-01-15'): Promise<void> {
  await db.exec(`update public.profiles set date_of_birth = '${dob}' where account_id = '${a.userId}';
    do $$ begin if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'accounts' and column_name = 'age_confirmed_at')
      then update public.accounts set age_confirmed_at = now() where id = '${a.userId}'; end if; end $$;`);
}

export interface World {
  g1: string; g2: string;
  O: Actor; C: Actor; M: Actor; V: Actor; O2: Actor; M2: Actor;
}
/** Two families: G1 with O (owner), C (caregiver), M (member), V (viewer) and G2 with O2 (owner) and M2 (member), all consented and confirmed adult. */
export async function buildWorld(db: Db): Promise<World> {
  limiterDb = db;
  const f1 = await newFamily(db, 'Slice three family', PEOPLE.owner);
  const C = await addMember(db, f1, PEOPLE.carol, 'caregiver');
  const M = await addMember(db, f1, PEOPLE.mina, 'member');
  const V = await addMember(db, f1, PEOPLE.vik, 'viewer');
  const f2 = await newFamily(db, 'Other family', PEOPLE.ola);
  const M2 = await addMember(db, f2, PEOPLE.max, 'member');
  const w: World = { g1: f1.groupId, g2: f2.groupId, O: f1.owner, C, M, V, O2: f2.owner, M2 };
  for (const a of [w.O, w.C, w.M, w.V, w.O2, w.M2]) await confirmAdult(db, a);
  return w;
}
/** Puts the world back as built: roles, no log entries, no open invites. Call in beforeEach. */
export async function restoreWorld(db: Db, w: World): Promise<void> {
  await db.exec(`
    update public.memberships set role = 'caregiver' where account_id = '${w.C.userId}';
    update public.memberships set role = 'member' where account_id = '${w.M.userId}';
    update public.memberships set role = 'viewer' where account_id = '${w.V.userId}';
    update public.memberships set role = 'owner' where account_id = '${w.O.userId}';
    delete from public.activity_log;
    delete from public.invites where used_at is null or refused_reason is not null;`);
}

/** POST to an Edge Function with an actor's access token (or none). */
export const call = (name: string, actor: Pick<Actor, 'accessToken'> | null, body: unknown) =>
  fn(name, body, actor ? { authorization: `Bearer ${actor.accessToken}` } : {});
export const readJson = async (r: Response): Promise<Record<string, unknown>> => (await r.json()) as Record<string, unknown>;
/** The first family of a world, in the shape addMember takes. */
export const familyOne = (w: World) => ({ groupId: w.g1, owner: w.O });
