// Slice 3 web e2e helpers (web-qa). NEW file: the protected slice 2 helpers (`./app.ts`, `../../support/*.ts`) are used, never edited.
// Written for the world AFTER the qa-lead's amendment (docs/testing/s3-protected-amendments/amend.mjs): a person who has just joined meets
// FS-1 "About you" first, and the harness's own members are already confirmed adults. This file does the confirming itself, so it does not
// depend on the amendment being applied. Everything is synthetic (example.test, invented names). Test ids: docs/testing/SLICE3_UI_CONTRACT.md.
//
// Who is who. The stand-in provider has four fixed identities (e2e/support/standin-oidc.ts, protected); each role gets one:
//   owner -> "owner" (Olive Owner), caregiver -> "sister" (Sita Sister), member -> "brother" (Bhanu Brother), viewer -> "stranger" (Sam Stranger).
//
// ASSUMED, NOT IN THE CONTRACT (one place to change; raised to the team lead in the report): the shell navigation test ids
// `nav-more` (the "More" tab/rail button) and `more-family` / `more-activity` (the rows it lists). SLICE3_UI_CONTRACT.md has no shell ids, and the
// pseudo-locale en-XA makes lookups by visible name impossible.
import { randomUUID } from 'node:crypto';
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { behindName } from './new-look.ts';
import { expect, type Browser, type Page } from '@playwright/test';
import { idToken, prepare, redeem, signIn } from '../../support/flow.ts';
import { IDENTITIES } from '../../support/standin-oidc.ts';
import { IDS, TEXT_VERSIONS, randomToken, resetSql, type Db } from '../../support/seed.ts';
import { sendSetup } from '../../support/setup-retry.ts';
import { installStandIn, setIdentity } from './app.ts';

export type Role = 'owner' | 'caregiver' | 'member' | 'viewer';
export const WHO: Record<Role, { identity: string; name: string; email: string }> = {
  owner: { identity: 'owner', name: IDENTITIES.owner!.name, email: IDENTITIES.owner!.email },
  caregiver: { identity: 'sister', name: IDENTITIES.sister!.name, email: IDENTITIES.sister!.email },
  member: { identity: 'brother', name: IDENTITIES.brother!.name, email: IDENTITIES.brother!.email },
  viewer: { identity: 'stranger', name: IDENTITIES.stranger!.name, email: IDENTITIES.stranger!.email },
};
export const VIEWPORTS = [
  { name: '360', width: 360, height: 740 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
] as const;
export const LOCALES = ['en-US', 'en-IN', 'en-XA'] as const;

const lit = (s: string) => `'${s.replace(/'/g, "''")}'`;

// ---------------------------------------------------------------------------------------------------------------- dates (India)
export interface Ymd { y: number; m: number; d: number }
/** Today's calendar date in Asia/Kolkata (S3-Q2): the date the 18th-birthday rule uses. */
export function indiaToday(now = new Date()): Ymd {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now).split('-').map(Number) as [number, number, number];
  return { y, m, d };
}
/** Seconds left until midnight in India; tests that sit on the 18th-birthday boundary skip when this is small, so they cannot flake across midnight. */
export function secondsToIndiaMidnight(now = new Date()): number {
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  return 86400 - (ist.getUTCHours() * 3600 + ist.getUTCMinutes() * 60 + ist.getUTCSeconds());
}
/** The date `years` years before today in India, plus `plusDays`; null when the calendar rolls (29 February in a non-leap year). */
export function dobYearsAgo(years: number, plusDays = 0): Ymd | null {
  const t = indiaToday();
  const dt = new Date(Date.UTC(t.y - years, t.m - 1, t.d + plusDays));
  if (plusDays === 0 && (dt.getUTCMonth() !== t.m - 1 || dt.getUTCDate() !== t.d)) return null;
  return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
}
export const iso = (v: Ymd) => `${v.y}-${String(v.m).padStart(2, '0')}-${String(v.d).padStart(2, '0')}`;
export const typed = (v: Ymd) => ({ day: String(v.d), month: String(v.m), year: String(v.y) });
export const ADULT_DOB: Ymd = { y: 1980, m: 3, d: 12 };
export const OLD_DOB: Ymd = { y: 1952, m: 5, d: 8 };
export const CHILD_DOB = (): Ymd => dobYearsAgo(10)!;

export async function typeDate(page: Page, prefix: 'about' | 'add', v: { day: string; month: string; year: string }): Promise<void> {
  await page.getByTestId(`${prefix}-day`).fill(v.day);
  await page.getByTestId(`${prefix}-month`).fill(v.month);
  await page.getByTestId(`${prefix}-year`).fill(v.year);
}

// ------------------------------------------------------------------------------------------------------------------- consent texts
/** The consent text versions in docs/compliance/consent-texts, as published rows: `parental-xxxxxxxx` and `managed-xxxxxxxx`. Read from the folder so the seed cannot drift. */
export function shippedTextVersions(): { parental: string; managed: string } {
  const dir = resolve(import.meta.dirname, '../../../docs/compliance/consent-texts');
  const files = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  const parental = files.find((f) => f.startsWith('parental-'));
  const managed = files.find((f) => f.startsWith('managed-'));
  if (!parental || !managed) throw new Error('docs/compliance/consent-texts has no parental-* or managed-* file');
  return { parental, managed };
}

// ----------------------------------------------------------------------------------------------------------------------- the family
export interface Member { role: Role; userId: string; profileId: string; name: string; email: string }
export interface Family { groupId: string; owner: Member; members: Partial<Record<Role, Member>> }

const inviteSql = (token: string, role: string, createdBy: string | null, claim: string | null) => `
  insert into public.invites (group_id, token_hash, role, claim_profile_id, created_by, expires_at, adult_confirmed_at)
  values ('${IDS.group}', sha256(convert_to('${token}', 'UTF8')), '${role}', ${claim ? `'${claim}'` : 'null'}, ${createdBy ? `'${createdBy}'` : 'null'}, now() + interval '7 days', now());`;

/** STORY-100: a joined member who has done FS-1 (works before and after the migration that adds the gate column is applied to a database). */
export const confirmAdultSql = (userId: string, dob = '1980-01-15') => `
  update public.profiles set date_of_birth = '${dob}' where account_id = '${userId}';
  update public.accounts set age_confirmed_at = now() where id = '${userId}';`;
/** Puts a joined member back in front of FS-1 (the gate is closed again and the date is forgotten). */
export const unconfirmSql = (userId: string) => `
  update public.profiles set date_of_birth = null where account_id = '${userId}';
  update public.accounts set age_confirmed_at = null where id = '${userId}';`;

/** Joins one stand-in identity with a raw invite token through the real HTTP flow (prepare-invite, Supabase Auth sign-in, redeem-invite). */
async function joinApi(who: string, token: string): Promise<string> {
  const nonce = randomToken();
  const id = await idToken(who, nonce);
  const p = await sendSetup('prepare-invite', () => prepare(token, id, nonce));
  if (p.status !== 200) throw new Error(`prepare-invite answered ${p.status} for ${who}`);
  const s = await signIn(id, nonce);
  if (s.status !== 200) throw new Error(`sign-in answered ${s.status} for ${who}`);
  const session = (await s.json()) as { access_token: string; user: { id: string } };
  const r = await sendSetup('redeem-invite', () => redeem(session.access_token, token));
  if (r.status !== 200) throw new Error(`redeem-invite answered ${r.status} for ${who}`);
  return session.user.id;
}

/**
 * Resets the database and builds one family: the owner (who joins through a bootstrap-style owner invite, like the admin script's) and the
 * requested members, each joined through the real flow and then confirmed as an adult. Display names are set to the stand-in names so tests can
 * name people. Also publishes the parental and managed-adult consent texts the FS-4 and FS-6 flows record.
 */
export async function seedFamily(db: Db, roles: Array<Exclude<Role, 'owner'>> = []): Promise<Family> {
  const v = shippedTextVersions();
  await db.exec(resetSql());
  await db.exec(`
    delete from public.activity_log;
    insert into public.consent_text_versions (kind, text_version) values
      ('privacy_notice', '${TEXT_VERSIONS.privacy_notice}'), ('family_visibility', '${TEXT_VERSIONS.family_visibility}'),
      ('parental', '${v.parental}'), ('managed_adult', '${v.managed}') on conflict do nothing;
    insert into public.groups (id, name) values ('${IDS.group}', 'Test family');
    insert into public.profiles (id, group_id, full_name) values ('${IDS.ownerProfile}', '${IDS.group}', ${lit(WHO.owner.name)});`);
  const ownerToken = randomToken();
  await db.exec(inviteSql(ownerToken, 'owner', null, IDS.ownerProfile));
  const ownerId = await joinApi(WHO.owner.identity, ownerToken);
  const owner: Member = { role: 'owner', userId: ownerId, profileId: IDS.ownerProfile, name: WHO.owner.name, email: WHO.owner.email };
  await db.exec(`${confirmAdultSql(ownerId, '1975-04-01')} update public.profiles set full_name = ${lit(owner.name)} where id = '${IDS.ownerProfile}';`);
  const members: Partial<Record<Role, Member>> = { owner };
  for (const role of roles) {
    const token = randomToken();
    await db.exec(inviteSql(token, role, ownerId, null));
    const userId = await joinApi(WHO[role].identity, token);
    const profileId = (await db.rows(`select own_profile_id from public.memberships where account_id = '${userId}'`))[0]![0]!;
    await db.exec(`${confirmAdultSql(userId, '1982-06-20')} update public.profiles set full_name = ${lit(WHO[role].name)} where id = '${profileId}';`);
    members[role] = { role, userId, profileId, name: WHO[role].name, email: WHO[role].email };
  }
  return { groupId: IDS.group, owner, members };
}
export const must = (f: Family, role: Role): Member => {
  const m = f.members[role];
  if (!m) throw new Error(`the seeded family has no ${role}`);
  return m;
};

/** An invite by SQL (as slice 2 does) for the browser's join flow: returns the raw token. `claim` makes it a handover invite. */
export async function newInviteFor(db: Db, f: Family, o: { role?: 'caregiver' | 'member' | 'viewer'; claim?: string } = {}): Promise<string> {
  const token = randomToken();
  await db.exec(inviteSql(token, o.role ?? 'member', f.owner.userId, o.claim ?? null));
  return token;
}

export interface ManagedOptions { name: string; dob: Ymd; by?: Role; relationship?: string; approved?: boolean }
/** A managed adult (no account) with its live managed-adult agreement, as FS-6 would have saved them. Returns the profile id. */
export async function addManagedAdult(db: Db, f: Family, o: ManagedOptions): Promise<string> {
  const id = randomUUID();
  const by = must(f, o.by ?? 'owner').userId;
  await db.exec(`
    insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship)
      values ('${id}', '${f.groupId}', null, ${lit(o.name)}, '${iso(o.dob)}', '${by}', '${o.relationship ?? 'parent'}');
    insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method)
      values ('${by}', '${id}', 'managed_adult', 'caregiver_on_behalf', '${shippedTextVersions().managed}', 'oral');`);
  return id;
}
/** A child profile with its parental agreement. `approved: false` is the "waiting for the owner" state of a child a caregiver added. */
export async function addChild(db: Db, f: Family, o: ManagedOptions): Promise<string> {
  const id = randomUUID();
  const by = must(f, o.by ?? 'owner').userId;
  const approved = o.approved ?? (o.by ?? 'owner') === 'owner';
  await db.exec(`
    insert into public.profiles (id, group_id, account_id, full_name, date_of_birth, managed_by, relationship, approved_at, approved_by)
      values ('${id}', '${f.groupId}', null, ${lit(o.name)}, '${iso(o.dob)}', '${by}', '${o.relationship ?? 'child'}',
              ${approved ? 'now()' : 'null'}, ${approved ? `'${f.owner.userId}'` : 'null'});
    insert into public.consent_records (account_id, subject_profile_id, kind, capacity, text_version, method)
      values ('${by}', '${id}', 'parental', 'parent', '${shippedTextVersions().parental}', 'button');`);
  return id;
}

/** `n` role_change entries, one per day going back from yesterday, ids only (the log holds nothing else), for the paging test. */
export async function seedActivity(db: Db, f: Family, n: number, target: Role = 'member'): Promise<void> {
  const t = must(f, target).userId;
  await db.exec(`
    insert into public.activity_log (group_id, actor_account_id, action, at, target_account_id, old_role, new_role)
    select '${f.groupId}', '${f.owner.userId}', 'role_change', now() - (g * interval '1 day') - interval '1 hour', '${t}',
           case when g % 2 = 0 then 'member' else 'viewer' end, case when g % 2 = 0 then 'viewer' else 'member' end
      from generate_series(1, ${n}) g;`);
}

/** Every row that could hold something about an account, for the "no trace" checks (STORY-100 AC8). Zero means nothing is left. */
export async function traceCount(db: Db, userId: string, email: string): Promise<number> {
  const r = await db.rows(`select
    (select count(*) from auth.users where id = '${userId}' or email = '${email}')
  + (select count(*) from auth.identities where user_id = '${userId}')
  + (select count(*) from public.accounts where id = '${userId}')
  + (select count(*) from public.profiles where account_id = '${userId}')
  + (select count(*) from public.memberships where account_id = '${userId}')
  + (select count(*) from public.consent_records where account_id = '${userId}')
  + (select count(*) from public.invite_claims where email = '${email}')
  + (select count(*) from public.activity_log where actor_account_id = '${userId}' or target_account_id = '${userId}')`);
  return Number(r[0]![0]);
}
export async function userIdOf(db: Db, email: string): Promise<string> {
  const r = await db.rows(`select id from auth.users where email = '${email}'`);
  if (!r[0]) throw new Error(`no auth user for ${email}`);
  return r[0][0]!;
}

// ------------------------------------------------------------------------------------------------------------------- the browser
/** Signs in with the stand-in as this role's person and waits for Home (so the person is past FS-1). The stand-in's identity is global: call this one session at a time. */
export async function signInAs(page: Page, role: Role): Promise<void> {
  await beginSignIn(page, role);
  await expect(page.getByTestId('home-title')).toBeVisible();
}
/** Signs in and stops: for people who are expected to meet FS-1 (or a refusal) instead of Home. */
export async function beginSignIn(page: Page, role: Role): Promise<void> {
  await setIdentity(WHO[role].identity);
  await installStandIn(page);
  await page.goto('/');
  await page.getByTestId('signin-google').click();
}
/** A second browser session (its own storage) for another role, e.g. the owner approving what a caregiver added. */
export async function newSessionAs(browser: Browser, baseURL: string | undefined, role: Role): Promise<Page> {
  const ctx = await browser.newContext(baseURL ? { baseURL } : {});
  const page = await ctx.newPage();
  await signInAs(page, role);
  return page;
}

/** Opens a row of the "More" page or rail. ASSUMED ids, see the header. */
export async function openMore(page: Page, item: 'family' | 'activity'): Promise<void> {
  const side = page.getByTestId(`nav-${item}`); // STORY-128, STORY-133: in the sidebar; on a phone Family is in the bar, and Activity stands behind the name on Home
  await expect(page.getByTestId('nav-home')).toBeVisible();
  if (await side.isVisible()) { await side.click(); return; }
  await behindName(page, 'activity');
}
export async function openFamily(page: Page): Promise<void> {
  await openMore(page, 'family');
  await expect(page.getByTestId('family-title')).toBeVisible();
}
/** The row of the Family list for a person, found by the name it shows (ids in the list are the server's, not ours). */
export const personRow = (page: Page, name: string) => page.locator('[data-testid^="family-person-"], [data-testid^="family-approve-"]').filter({ hasText: name });

/** Accept the four consent screens of a join, as the slice 2 specs do (not exported by the protected specs). */
export async function acceptConsent(page: Page): Promise<void> {
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-understood').check();
  await page.getByTestId('consent-agree').click();
  await page.getByTestId('consent-next').click();
  await page.getByTestId('consent-acknowledge').click();
}

/** Tabs until the element with this test id has focus (at most 60 presses): the test fails if it cannot be reached by keyboard. */
export async function tabTo(page: Page, testId: string): Promise<void> {
  for (let i = 0; i < 60; i++) {
    if (await page.evaluate((id) => document.activeElement?.closest('[data-testid]')?.getAttribute('data-testid') === id, testId)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`${testId} is not reachable with Tab`);
}
export async function expectNoHorizontalOverflow(page: Page, label: string): Promise<void> {
  const m = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth }));
  expect(m.scrollW, `horizontal overflow on ${label}`).toBeLessThanOrEqual(m.clientW);
}
/** Every word of 3+ letters on the screen is accented in en-XA, so a plain-ASCII word is a string that bypassed the catalogue. `allow` lists synthetic names shown on purpose. */
export async function expectNoPlainEnglish(page: Page, label: string, allow: string[] = []): Promise<void> {
  let text = (await page.locator('main, [role="dialog"], [role="alertdialog"]').allInnerTexts()).join(' ');
  // the invite link on SI-8 is data too: a URL and a random token, not a catalogue string (everything else stays strict)
  for (const link of await page.getByTestId('invite-link').allInnerTexts()) if (link.trim() !== '') text = text.replaceAll(link.trim(), ' ');
  text = text.replace(/\bhttps?:\/\/\S+/g, ' ');
  for (const a of allow) text = text.replaceAll(a, ' ');
  // dates are data, not catalogue strings: en-XA transforms templates only, and the month names come from Intl (packages/i18n formatDate)
  text = text.replace(/\b\d{1,2} [A-Z][a-z]{2,4} \d{4}\b/g, ' ');
  const plain = text.split(/[^A-Za-z\u00C0-\u024F]+/).filter((w) => /^[A-Za-z]{3,}$/.test(w));
  expect.soft(plain, `plain ASCII words on ${label} under en-XA: a string is not going through the catalogue`).toEqual([]);
}

/** Counts requests that change data on the Supabase origin (anything but GET/HEAD/OPTIONS), so "nothing is sent" can be asserted. */
export function watchWrites(page: Page): { count: () => number; urls: () => string[] } {
  const seen: string[] = [];
  const api = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.origin === api && !['GET', 'HEAD', 'OPTIONS'].includes(r.method()) && !u.pathname.startsWith('/auth/v1/token')) seen.push(`${r.method()} ${u.pathname}`);
  });
  return { count: () => seen.length, urls: () => [...seen] };
}
/** Makes every data-changing request to the Supabase origin fail with a 500 until the returned function is called ("the server said no"). Name-free on purpose: the function names are the backend's. */
export async function failWrites(page: Page): Promise<() => Promise<void>> {
  const api = new URL(process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321').origin;
  const handler = (route: import('@playwright/test').Route) => {
    const r = route.request();
    const u = new URL(r.url());
    if (['GET', 'HEAD', 'OPTIONS'].includes(r.method()) || u.pathname.startsWith('/auth/v1/token')) return route.fallback();
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"server_error"}' });
  };
  await page.route(`${api}/**`, handler);
  return () => page.unroute(`${api}/**`, handler);
}
/** The page path after an owner-only screen is open, to be reused as a "stale link" by someone who may not use it. Fails if the screen has no address of its own. */
export function addressOf(page: Page, notThe: string): string {
  const u = new URL(page.url());
  const path = u.pathname + u.search;
  expect(path, 'the screen must have its own address (a stale link is possible)').not.toBe(notThe);
  expect(u.hash, 'no token or personal data in the address').toBe('');
  return path;
}

/** SI-7 handover (R13): switch on, choose the person, and type the Google email the invite is bound to. `email` is the Google email of the person who will open it. */
export async function chooseHandover(page: Page, name: string, email: string): Promise<void> {
  await page.getByTestId('invite-for-switch').click();
  await page.locator('[data-testid^="invite-for-"]:not([data-testid="invite-for-switch"])').filter({ hasText: name }).click();
  await page.getByTestId('invite-email').fill(email);
}

/** Row count of every table in `public`, by name: "nothing else changed" is a comparison of two of these (STORY-092 AC9, S3-Q1). */
export async function tableCounts(db: Db): Promise<Record<string, number>> {
  const rows = await db.rows(`select table_name, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', table_name), false, true, '')))[1]::text
    from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  return Object.fromEntries(rows.map((r) => [r[0]!, Number(r[1])]));
}
