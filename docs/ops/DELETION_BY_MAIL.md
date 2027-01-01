# Someone asks by mail to be deleted (operator guide)

Owner: team lead. Written 1 Jan 2027 by the compliance-reviewer (OD-049). This is compliance guidance, not legal advice.
Our texts promise: an answer within **7 days**, with the date by which everything will be gone, and everything gone within **30 days of the request**.

The SQL below was run with made-up people on a local database that has our tables and a stand-in for the sign-in tables (1 Jan 2027). It has never been run on the hosted project: that your SQL Editor
may do this there is **not verified**. If a block ends with an error, nothing was changed; tell the team lead.

## 1. Answer, and send them to the app if you can
Most people can do it themselves, and see the date at once. Answer within 7 days, for example:

> You can do this yourself: open the app or the website, Settings, Your privacy, Delete my account. It shows you the date by which everything
> will be gone. If you cannot sign in, tell me, and I will call you.

If they can sign in, you are done here: go to step 5.

**If it is about someone without their own sign-in** (a child, or an adult without a phone): no SQL. You, as the owner of the family, open Family, choose the
person, Withdraw consent. The app shows the dates. Ask the person, or the child's parent, first. Then go to step 5.

## 2. They cannot sign in: make sure it is them
- **Call the number you already have,** or meet them. A mail, a message or a call from an unknown number is not enough.
- If they only lost their Google account and want to stay, use `NEW_GOOGLE_ACCOUNT.md` instead.
- If they own a family that others have joined, stop: someone else must become the owner first. Ask the team lead.
- Offer them a copy of their data first. Without a sign-in they cannot make one later.
- Tell them: reports they added for others stay with those people, and copies that someone saved earlier are outside the app.

Ask a member of the family for the address of the person's page in the web app. It ends in `/family/person/<profile id>`. In Supabase, SQL Editor:

```sql
select p.account_id, p.full_name, m.role
  from public.profiles p
  left join public.memberships m on m.account_id = p.account_id
 where p.id = '<PROFILE ID>';
```

`full_name` must be the person you spoke to. If `account_id` is empty, they have no sign-in: see step 1.

## 3. Ask for the deletion in their place
The same function as the button in the app, with the same checks. It signs them out everywhere. Fill in only the value in `< >`. Don't save the query with a
name, and don't copy, screenshot or send an error message.

```sql
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"<ACCOUNT ID>"}', true);
set local role authenticated;
select public.request_account_deletion('web');
commit;
```

- `owner_must_transfer`: others are in their family, see step 2.
- `managed_profiles_remain`: they are alone in their family and still look after someone. Ask the team lead.
- The record says "on the website"; there is no third choice. That is fine.

Then look up the dates:

```sql
select (requested_at + interval '7 days') at time zone 'Asia/Kolkata' as can_change_their_mind_until,
       (due_by at time zone 'Asia/Kolkata')::date as everything_gone_by
  from public.deletion_requests
 where account_id = '<ACCOUNT ID>' and completed_at is null and cancelled_at is null;
```

**Which date to tell them.** We promise 30 days from the day their **mail** arrived; `everything_gone_by` counts from today. In practice the nightly job deletes
on the first night after the 7 days, and the last backup copy is gone 7 days later: about 15 days from today. So if you do this within 7 days of the mail, tell them
"mail + 30 days", and check on day 9 (step 4) that it happened. If you are later than that, tell them `everything_gone_by`, and write the reason in your note.

## 4. Tell them, and if they change their mind
Answer the mail: "Your account will be deleted. You can change your mind until <date>. Everything, backup copies included, will be gone by <date>."

If they change their mind within the 7 days and can sign in again, they press Keep my account. If not, run this, **never on day 7 or later**:

```sql
begin;
select set_config('request.jwt.claims', '{"role":"authenticated","sub":"<ACCOUNT ID>"}', true);
set local role authenticated;
select public.cancel_my_deletion();
commit;
```

The nightly job does the rest. On day 9 after step 3, look once: `select count(*) from public.accounts where id = '<ACCOUNT ID>';` must say 0. If it says 1, tell the team lead.
When the date has passed, tell them that it is done (`docs/PROD_SETUP.md`, step 12).

## 5. Your note and the mailbox
- Note in your private records, never in the repository: the date of the mail, the date of the answer, what was done, the date it was finished. No name, no health data. Delete it after 12 months.
- **When the request is done, delete the mails about it,** yours too, and empty the mailbox's Trash. This is for every mail to the privacy contact, not only for deletions.
- **Once a year, on 1 January:** delete every mail that is left, except a request that is still open, and empty the Trash. We promise "at most 12 months".
