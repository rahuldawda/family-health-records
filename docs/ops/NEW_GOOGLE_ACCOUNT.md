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
- **Do steps 1 to 3 in one call.** Don't stop between step 2 and step 3.
- Run each block in Supabase → SQL Editor exactly as written, with only the values in `< >` filled in. Don't save the query with a name.
- **Never copy, screenshot or send an error message.** It can contain an email address, and so can the database's own log.
- Nothing from this goes into GitHub. The repository is public.

## 1. Find the login, and check that it is this person's
Ask another member of the family to open the person's page in the web app and send you its address: it ends in `/family/person/<profile id>`.

```sql
select p.account_id, p.full_name, m.role, u.email as present_address,
       (select count(*) from auth.identities i where i.user_id = p.account_id) as google_accounts
  from public.profiles p
  left join auth.users u on u.id = p.account_id
  left join public.memberships m on m.account_id = p.account_id
 where p.id = '<PROFILE ID>';
```

- **`full_name` must be the person you are speaking to.** If not, stop: somebody sent you the wrong page, and going on would give one
  person another person's login.
- Ask the person to **say their old address by themselves**. Don't read `present_address` out and don't correct them. If they don't know it,
  or it is another one, stop and ask the team lead.
- If `account_id` is empty, this person has no login: send them an invite instead.
- If `present_address` ends in `@closed.invalid`, you closed this login after an earlier try (step 4). Check in your note that it was this
  person, and use that address as the old one in step 2.

Now ask for the full address of the new Google account, spelled out, and read it back. While the Google sign-in of our app is in "Testing",
**add the new address to its list of test users first** (console.cloud.google.com, Google Auth Platform, Audience). Without that, Google stops the person.

## 2. Switch it over
This signs the person out on every device; a device that is open can go on for up to an hour.

```sql
begin;
do $$
declare
  v_account uuid := '<ACCOUNT ID>';
  v_old text := lower(btrim('<OLD ADDRESS>'));
  v_new text := lower(btrim('<ADDRESS OF THE NEW GOOGLE ACCOUNT>'));
begin
  if not exists (select 1 from public.accounts a join auth.users u on u.id = a.id where a.id = v_account and lower(u.email) = v_old) then
    raise exception 'nothing changed: this account does not have that old address';
  end if;
  if v_new !~ '^[^@[:space:]<>]+@[^@[:space:]<>]+$' then
    raise exception 'nothing changed: check the new address';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_new and id <> v_account)
     or exists (select 1 from auth.identities where lower(identity_data ->> 'email') = v_new and user_id <> v_account) then
    raise exception 'nothing changed: another login has the new address';
  end if;
  delete from auth.identities where user_id = v_account;
  delete from auth.sessions where user_id = v_account;
  delete from auth.flow_state where user_id = v_account;
  delete from auth.one_time_tokens where user_id = v_account;
  update auth.users set email = v_new, email_change = '', email_change_token_new = '', email_change_token_current = '', email_change_confirm_status = 0
   where id = v_account;
end $$;
commit;
```

"Another login has the new address": the new account may have tried to join before. An unfinished join is removed by itself after about a day; try
again then. If it is still there, ask the team lead.

## 3. The person signs in, while you are still on the phone
They open the app and sign in with the new Google account. **They must tell you that they see their own records.** Then run the block of step 1
again: `google_accounts` must be 1. (The number alone does not say whose account it is, so ask first.)
- **"Invite only" appears:** the address was misspelled. Run step 2 again: the old address is now the misspelled one.
- **It works:** take the old address off Google's list of test users. If the person is not the owner of the family, tell the owner that
  the login was moved: the app's Activity does not show it.
- **They cannot sign in during this call:** go to step 4. Don't leave the login waiting for an address that may be misspelled.

Write in your private note: the date, who you spoke to, and that the login was switched. No address and no health details.

## 4. Only if step 3 did not work: close the login until the next try
Nobody can get in after this, and nothing is lost. For the next try, start again at step 1.

```sql
begin;
do $$
declare
  v_account uuid := '<ACCOUNT ID>';
begin
  if exists (select 1 from auth.identities where user_id = v_account) then
    raise exception 'nothing changed: this login has a Google account';
  end if;
  update auth.users set email = v_account || '@closed.invalid' where id = v_account;
  if not found then
    raise exception 'nothing changed: check the account id';
  end if;
end $$;
commit;
```

If it says "this login has a Google account", someone did sign in. If that was not the person on the phone, tell the team lead at once.

## Before the first real report goes in, and after a restore
Three checks. **No login has two Google accounts:** this must return no rows. If it does, tell the team lead: someone may have used that
login with another Google account.

```sql
select user_id, count(*) from auth.identities group by user_id having count(*) > 1;
```

**The rule is on:** this must return one row with `O`.

```sql
select tgenabled from pg_trigger where tgname = 'one_identity_per_user' and tgrelid = 'auth.identities'::regclass;
```

**The rule works** (at least one person must have joined). This must **fail** with "a login has one Google account". It changes nothing. If it
ends without an error, the rule does not work: keep the app closed and tell the team lead. Another error, such as "permission denied",
proves nothing: tell the team lead too.

```sql
begin;
insert into auth.identities (provider_id, user_id, identity_data, provider)
  select 'probe', user_id, '{}'::jsonb, 'probe' from auth.identities limit 1;
rollback;
```
