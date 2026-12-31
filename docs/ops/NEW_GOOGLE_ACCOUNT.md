# Someone moved to a new Google account (operator guide)

Owner: team lead. Written 31 Dec 2026 for STORY-086 AC9. A person's login accepts **one** Google account, the one they joined with. The
database refuses a second one, even when it has the same email address. So a person who lost their Google account, or changed to another
one, cannot get in by themselves: you switch their login over by hand. Their records, role and charts stay as they are.

The SQL below is read from this page and run by a test on a local database
(`backend/supabase/functions/tests/STORY-086.one-google-account.int.test.ts`). It has never been run on the hosted project: that your
SQL Editor may change these tables there is **not verified**. If a block ends with an error, nothing was changed; tell the team lead.

**A new address of the same Google account needs nothing.** The person signs in as always.

## Rules
- **Confirm the person first, by voice or in person.** Whoever controls the new Google account gets everything this person can see. Call the
  number you already have. A message, an email or a call from an unknown number is not enough, however urgent it sounds.
- Never do this for someone who only says they speak for the person, except a carer you know, after you have spoken to the person.
- Run each block in Supabase → SQL Editor exactly as written, with only the values in `< >` filled in. Don't save the query with a name.
- **Never copy, screenshot or send an error message.** It can contain an email address. Note only that the step failed.
- Nothing from this goes into GitHub. The repository is public.

## 1. Find the login
Ask another member of the family to open the person's page in the web app and send you its address: it ends in `/family/person/<profile id>`.

```sql
select p.account_id, (select count(*) from auth.identities i where i.user_id = p.account_id) as google_accounts
  from public.profiles p where p.id = '<PROFILE ID>';
```

`account_id` is what step 2 needs. If it is empty, this person has no login: send them an invite instead.

## 2. Switch it over
Ask the person to spell the full address of the new Google account, and read it back. This signs them out on every device; a device that is
open can go on for up to an hour.

```sql
begin;
do $$
declare
  v_account uuid := '<ACCOUNT ID>';
  v_address text := lower(btrim('<ADDRESS OF THE NEW GOOGLE ACCOUNT>'));
begin
  if not exists (select 1 from public.accounts where id = v_account) then
    raise exception 'nothing changed: check the account id';
  end if;
  if v_address !~ '^[^@[:space:]<>]+@[^@[:space:]<>]+$' then
    raise exception 'nothing changed: check the address';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_address and id <> v_account) then
    raise exception 'nothing changed: another login has that address';
  end if;
  delete from auth.identities where user_id = v_account;
  delete from auth.sessions where user_id = v_account;
  update auth.users set email = v_address where id = v_account;
end $$;
commit;
```

## 3. The person signs in, while you are still on the phone
They open the app and sign in with the new Google account. Ask whether they see their own records. Then run the block of step 1 again:
`google_accounts` must be 1.
- **"Invite only" appears:** the address was misspelled. Run step 2 again with the right one.
- **`google_accounts` is 0 and they cannot sign in now:** leave it. The login waits for that address and nobody else gets in.

Write in your private note: the date, who you spoke to, and that the login was switched. No address and no health details.

## Before the first real report goes in, and after a restore
Two checks. The first must return no rows (no login has two Google accounts); the second must return one row with `O` (the rule is on).

```sql
select user_id, count(*) from auth.identities group by user_id having count(*) > 1;
```

```sql
select tgenabled from pg_trigger where tgname = 'one_identity_per_user' and tgrelid = 'auth.identities'::regclass;
```

If the first returns a row, tell the team lead: someone may have used that login with another Google account.
