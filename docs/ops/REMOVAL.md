# Removing one report or one value on request (operator guide)

Owner: team lead. Written by devops (23 Dec 2026) for OD-039: until v1.1 the app has no way to delete a report or a value, so a
family member asks the privacy contact (STORY-109) and the operator does it. Background: compliance's view is that this is enough for
v1; counsel to confirm. Rehearsed once on a local stack with made-up data (bottom of this page). Never run on the hosted project yet.

Times our texts promise: reply within 7 days, fix or explain within 30. Backups keep a copy for 7 more days.

## Rules
- **Ids only.** Never search or filter by a name, a file name, a lab, a date of a result or a value. Never select the value, text,
  marker, lab or doctor columns, and don't open the report. Every query below lists its columns; keep them that way.
- Run SQL in Supabase → SQL Editor, each block exactly as written. `set local role service_role` makes the statements run with the
  server's own rights and no more. Don't remove that line: without it you are the database owner and nothing limits a slip.
  Don't save the query with a name.
- **Never edit a block** beyond the values in `< >`, and **never copy, screenshot or send an error message.** Some database errors
  print the whole row ("Failing row contains ..."), which is health data. Note only that the step failed, close the tab and tell
  the team lead.
- No key or password is needed on your computer.
- Nothing from this goes into GitHub (issues, pull requests, commits). The repository is public.

## 1. Take the request, then confirm it with the person who decides
Reply to the asker within 7 days of the day the request arrived, and **do the removal within those 7 days**. **Day 22 is the last
day** (the request arrives on day 0): everything must be gone by day 30 after the request, and backups keep a copy for 7 more days
after a removal, so day 22 + 7 is still inside day 30. Do steps 3 and 4 the same day; nothing waits out the 30 days of the Trash.
If it is not to be removed (for example: the person who decides did not confirm), write why not.

**Later than day 22** (also when you start late): remove it at once all the same. There is no safe step that takes it out of the
backups already made, so don't delete or edit backup copies: **day 30 is missed**. Tell the person so, with the date the last copy
is gone (the day of the removal + 8), and write it in the note.

The app tells anyone who may change a report (a caregiver too) to ask you, so take the request from anyone. **Remove nothing yet.**
Only the person the records are about decides:

| The records are about | Who decides |
| --- | --- |
| An adult with their own sign-in | that person |
| A child | the parent |
| An adult someone else manages | that adult, or whoever recorded their consent |

A report or value in the wrong person's chart: the person whose chart it is decides. The person it is really about may also ask;
their confirmation is not needed. Show neither of them the other's results.

Confirm with them **outside the app** (a call or in person), even if someone else asked. Ask only "remove this report (sent on
<date>), yes or no, and should its values go too?"; don't discuss or write down results. No confirmation, no removal. Note who
confirmed and when. Source: compliance, Part 0 (23 Dec 2026).

## 2. Find the ids without reading health data
**Report id.** Ask the person to open the report in the web app and send the address: it ends in `/reports/<report id>`. An Android
user signs in to the web app for this. Don't ask for a screenshot or the value.

```sql
select id, status, storage_provider, object_key, profile_id, uploaded_by, created_at, page_count, deleted_at
  from public.documents where id = '<REPORT ID>';
```

Write down `storage_provider` and `object_key` (a random id) now: they are gone after the purge. The same file uploaded twice is two
reports; this lists the other copies, ids only:

```sql
select d.id, d.created_at, d.storage_provider, d.object_key
  from public.documents d join public.documents x on x.id = '<REPORT ID>'
   and d.profile_id = x.profile_id and d.source_sha256 = x.source_sha256 and d.id <> x.id;
```

**Profile id** (whose records they are). Ask for the address of that person's page in the web app: it ends in
`/family/person/<profile id>`. It must be the same as `profile_id` in the query above; if not, stop and ask again. If they cannot
send it, take `profile_id` from the query and confirm the report's upload date with the person who decides.

**Value id** (one value, or the list you note before erasing all of a report's values). The person says where it is on the report:
"page 2, third result from the top". `from_top` runs from 0 (top) to 1 (bottom).

```sql
select id, profile_id, page_no, round(bbox[2]::numeric, 3) as from_top, round(bbox[1]::numeric, 3) as from_left, verification_status, source_deleted
  from public.lab_values where document_id = '<REPORT ID>' order by page_no, bbox[2], bbox[1];
```

If two rows could be meant, ask again. For a report that was already purged (`document_id` is empty) there is no safe way to pick a
value by position: see "What today's functions cannot do".

## 3. Remove
Choose by what was asked. If the request does not say whether the values should go too, ask. The default for a removed report is
that values already in the charts **stay**, labelled "source deleted" (OD-038).

Each block stops with `nothing changed: ...` or `not_found` and changes nothing unless the ids match. If it does, check what you
pasted; don't alter the block.

**`<CODE>`** (in A, B and C) says why, and is kept in place of what is erased: `wrong_person`, `data_request` or `legal`.

**The change history.** The app keeps the old and new content of every correction, with the typed reason. B and C erase it for
what they remove; who changed something and when stays. A erases it for results that were set aside as "Not a test result".

**Before A or B**, run the value query of step 2 and put every value id with its `page_no` and `from_top` in the note (step 6):
after the purge they cannot be told apart.

### A. Remove a report, keep its confirmed values
```sql
begin;
set local role service_role;
do $$
declare
  v_report  uuid := '<REPORT ID>';
  v_profile uuid := '<PROFILE ID>';
  v_code    text := '<CODE>';
  n integer;
begin
  update public.documents set deleted_at = now() - interval '30 days 1 hour'
   where id = v_report and profile_id = v_profile and status = 'ready' and (deleted_at is null or deleted_at > now() - interval '30 days');
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'nothing changed: check the ids'; end if;
  perform public.erase_reading(id, v_profile, v_code) from public.lab_values
   where document_id = v_report and profile_id = v_profile and verification_status = 'rejected';
end $$;
commit;
```
It must end without an error. A and B also take a report that is already in the Trash. The back-dated time puts it past the
30-day Trash, so nobody can restore it and the next purge takes it.
Then run the purge (step 4).

### B. Remove a report and erase its values
```sql
begin;
set local role service_role;
do $$
declare
  v_report  uuid := '<REPORT ID>';
  v_profile uuid := '<PROFILE ID>';
  v_values  integer := <NUMBER OF VALUES IN STEP 2>;
  v_code    text := '<CODE>';
  n integer;
begin
  update public.documents set deleted_at = now() - interval '30 days 1 hour'
   where id = v_report and profile_id = v_profile and status = 'ready' and (deleted_at is null or deleted_at > now() - interval '30 days');
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'nothing changed: check the ids'; end if;
  n := public.erase_report_readings(v_report, v_profile, v_code);
  if n <> v_values then raise exception 'nothing changed: another number of values'; end if;
end $$;
commit;
```
`<NUMBER OF VALUES IN STEP 2>` is the number of rows the value query returned. `erase_report_readings` empties every value of the
report and erases its change history. The purge then deletes the emptied (`rejected`) rows with the file. Run the purge (step 4).

### C. Erase one value (the report stays)
```sql
begin;
set local role service_role;
select public.erase_reading('<VALUE ID>', '<PROFILE ID>', '<CODE>') as emptied;
commit;
```
It must end without an error. `emptied` 1: the value has left charts and counts, its content and its change history are erased. The
empty row stays (ids and page number). `emptied` 0: the row was already purged and only its history was left, which is now erased.
The value is still printed in the report file and its stored page text: to remove that too, remove the report (A or B).

## 4. Run the purge (A and B only)
GitHub → Actions → **purge** → Run workflow, branch `main`. It is the nightly job; it also does its usual other clean-ups. It must
end green. If it is red, the report stays claimed and the job retries every night; tell the team lead.

## 5. Check
```sql
select (select count(*) from public.documents where id = '<REPORT ID>') as report,
       (select count(*) from public.document_pages where document_id = '<REPORT ID>') as pages;
select id, verification_status, source_deleted, (document_id is null) as report_gone
  from public.lab_values where id in ('<VALUE ID>', '<VALUE ID>');
```
- A: `report` 0, `pages` 0; each noted value: `confirmed` or `auto_accepted`, `source_deleted` true, `report_gone` true.
- B: `report` 0, `pages` 0; the second query returns no rows.
- C: one row, `rejected` (none if `emptied` was 0).
- **The history** (B and C): the query below counts entries that still hold content. It must say 0. It shows no content; keep it so.
  ```sql
  select count(*) from public.change_history
   where (lab_value_id in ('<VALUE ID>', '<VALUE ID>') or document_id = '<REPORT ID>')
     and (before is not null or after is not null or reason is not null or reason_code is not null);
  ```
  For B, list every noted value id. For C, leave out `or document_id = ...` (other values of the report keep their history).
- **The file** (A and B): in Cloudflare R2 (`r2`) or Backblaze (`b2`), search the documents bucket for the `object_key`. It must not
  be there. In Backblaze also switch on the display of **all file versions**: the file may be listed as hidden for up to 2 days.
  For a removal on request, delete all its versions by hand, or look again after 2 days.

**Backblaze warning (not verified against the live account).** Backblaze buckets keep old versions by default, and the app's delete
then only hides the file. The documents bucket `documents-overflow` therefore needs the lifecycle setting "Keep only the last version
of the file". If the file is still listed after 2 days, delete all its versions by hand and set the lifecycle. Source: search summaries of https://www.backblaze.com/docs/cloud-storage-file-versions and
https://www.backblaze.com/docs/cloud-storage-lifecycle-rules, 23 Dec 2026 (the pages themselves could not be opened).
docs/OWNER_SETUP.md must ask for this setting before the first family report is uploaded.

## 6. Tell the person, and write the note
Tell them it is done, that backups hold a copy for 7 more days, and that copies already downloaded ("Download my data", a saved or
shared file) cannot be recalled.

After C also say: "The result is gone from your charts. It is still printed in the report; to remove it there too, we remove the
whole report." If your own saved copy of the family (offline drive) holds what was removed, delete that copy or make a new one.

The family's Activity list will show that a report was deleted and purged (A and B), with no name of
who did it.

Keep the note with your private records (with the backup key's offline copies or in your password manager), **never in the
repository**. No names, no values, no file names, no screenshots.

```
Ref:            R-<number>
Received:       <date>        Done: <date>
Asked by:       <account id>
Confirmed by:   <account id of the person who decides>   on <date>   how: call | in person
Action:         A | B | C
Profile id:     <id>
Report id:      <id>          Storage: r2|b2   Object key: <id>
Value ids:      <each id with page_no and from_top, or none>
Checks:         passed | what failed
Backups clear:  <done date + 8 days>
Redone after restore: <date, or not needed>
```

30 days after "Done", delete "Asked by", "Confirmed by" and "Object key". For B and C also delete "Profile id", "Report id" and "Value ids".
For A keep them while those values are still in the app, and delete them when the values are erased or the person's account or
profile is deleted. Keep "Ref", the dates and "Action", and delete those 12 months after "Done".

## After a database restore
A restore brings back rows that existed when the copy was taken. The restore script replays **account deletions only**
(STORY-098 AC8), not these removals. Before the app is reopened, take every note whose "Done" date is on or after the date of the
restored copy and do steps 3 to 5 again. If A or B then says `nothing changed` and the report already shows a `deleted_at`, the
copy was taken between the removal and the purge: run the purge (step 4) and check. After A or B the file is already gone from storage; the purge treats a missing file as done.

## What today's functions cannot do
Don't work around these as the database owner; ask the team lead.
1. **Delete the row of one value.** Nobody has delete rights on `lab_values`, the server included. C empties it instead; the row
   goes when its report is purged.
2. **Remove a report that is still uploading** (`status` `uploading`): the nightly `expire-uploads` removes it; wait and check again.
3. **Pick a value of an already purged report** by position, if it was erased or has no position. Missing: an operator list of a
   profile's source-less values that shows nothing but ids and upload times. Use the ids in the note; without them, tell the
   person and ask the team lead.
4. **Replay after a restore by itself.** Missing: a removal marker like the account-deletion tombstones.

## Rehearsal record

23 Dec 2026, local stack (database, Auth, REST, Edge Functions, MinIO standing in for R2), made-up data: one owner, one managed
adult `..c2` (`..c1` is the wrong person), reports `..d1` to `..d3`, values `..e1` to `..e6`, each changed once by the owner so
that it has a history entry. The SQL blocks of A, B, C, the history count and step 5 were run as written through
`psql -U postgres` (what the SQL Editor connects as), with made-up ids put in: first the history counts and four runs that must
change nothing, then the real ones, the purge and the checks. Ids are shortened to `..xx`.

```
seed exit 0
file stored
file stored
file stored
$ step history_count V=..e1,..e2 R=..d1
 count 
-------
     2
(1 row)

$ step history_count V=..e3 R=(left out)
 count 
-------
     1
(1 row)

$ step B R=..d1 P=..c1 N=2 data_request
BEGIN
SET
ERROR:  nothing changed: check the ids
$ step B R=..d1 P=..c2 N=1 data_request
BEGIN
SET
ERROR:  nothing changed: another number of values
$ step C V=..e3 P=..c1 wrong_person
BEGIN
SET
ERROR:  not_found
$ step C V=..e3 P=..c2 no_such_code
BEGIN
SET
ERROR:  bad_request
$ step history_count V=..e1,..e2 R=..d1
 count 
-------
     2
(1 row)

$ step B R=..d1 P=..c2 N=2 data_request
BEGIN
SET
DO
COMMIT
$ step C V=..e3 P=..c2 wrong_person
BEGIN
SET
 emptied 
---------
       1
(1 row)

COMMIT
$ step A R=..d3 P=..c2 data_request
BEGIN
SET
DO
COMMIT
$ step history_count V=..e1,..e2 R=..d1
 count 
-------
     0
(1 row)

$ step history_count V=..e3 R=(left out)
 count 
-------
     0
(1 row)

$ step history_count V=..e4 R=(left out)
 count 
-------
     1
(1 row)

$ step history_count V=..e6 R=(left out)
 count 
-------
     0
(1 row)

$ step history_count V=..e5 R=(left out)
 count 
-------
     1
(1 row)

$ node ops/purge.ts
ok
exit 0
$ step check R=..d1 V=..e1,..e2
 report | pages 
--------+-------
      0 |     0
(1 row)

 id | verification_status | source_deleted | report_gone 
----+---------------------+----------------+-------------
(0 rows)

$ step check R=..d3 V=..e5,..e6
 report | pages 
--------+-------
      0 |     0
(1 row)

                  id                  | verification_status | source_deleted | report_gone 
--------------------------------------+---------------------+----------------+-------------
 ..e5 | confirmed           | t              | t
(1 row)

$ step check R=..d2 V=..e3,..e4
 report | pages 
--------+-------
      1 |     1
(1 row)

                  id                  | verification_status | source_deleted | report_gone 
--------------------------------------+---------------------+----------------+-------------
 ..e3 | rejected            | f              | f
 ..e4 | confirmed           | f              | f
(2 rows)

$ step C V=..e5 P=..c2 wrong_person
BEGIN
SET
 emptied 
---------
       1
(1 row)

COMMIT
$ step C V=..e6 P=..c2 wrong_person
BEGIN
SET
 emptied 
---------
       0
(1 row)

COMMIT
$ step history_count V=..e5,..e6 R=(left out)
 count 
-------
     0
(1 row)

file d1 gone
file d2 still present
file d3 gone
```

Read it as follows: B emptied and removed both values of `..d1`; C emptied `..e3` and left the report `..d2` and its file (the
count for `..e4`, another value of that report, was not touched); A removed `..d3`, erased the history of the set-aside value
`..e6` and kept `..e5`; C on `..e5` after its report was purged erased what was left (`emptied 1`), and on `..e6`, whose row the
purge had deleted, `emptied 0`.

**Not rehearsed:** the hosted SQL Editor and whether it allows `set local role service_role` and `do` blocks; the Run workflow
button (the same script, `node ops/purge.ts`, was run); real R2 and Backblaze; a report stored in Backblaze; doing a removal
again after a restore.

### STORY-112 AC7, following the page again (23 Dec 2026)

Local stack, made-up data: a made-up family, the person `..p1` (`..p2` is another person), three reports `..d1` to `..d3` uploaded
through the app's upload functions, each with one page row and two values `..e1` to `..e6`, each corrected once. The SQL was read
from this page and run through `psql -U postgres`; step 4 was `node ops/purge.ts`; the files were asked for through signed links
(404 gone, 206 there). Done: A on `..d1`, B on `..d2` (already in the Trash), C on `..e5`. The history of `..e1`, `..e2` stays
because A keeps those values; `..e6` was not asked for. Random ids that do not matter are shown as `<random id>`.

```
$ step 2 report R=..d1
                  id                  | status | storage_provider |              object_key              |              profile_id              |             uploaded_by              |          created_at           | page_count | deleted_at
--------------------------------------+--------+------------------+--------------------------------------+--------------------------------------+--------------------------------------+-------------------------------+------------+------------
 ..d1 | ready  | r2               | <random id> | ..p1 | <random id> | 2026-12-23 22:02:04.686884+00 |            |
(1 row)

$ step 2 values R=..d1
                  id                  |              profile_id              | page_no | from_top | from_left | verification_status | source_deleted
--------------------------------------+--------------------------------------+---------+----------+-----------+---------------------+----------------
 ..e1 | ..p1 |       1 |    0.200 |     0.100 | confirmed           | f
 ..e2 | ..p1 |       1 |    0.400 |     0.100 | confirmed           | f
(2 rows)

$ step 5 history V=..e1,..e2 R=..d1
 count
-------
     2
(1 row)

$ step 3 A R=..d1 P=..p2 data_request   (wrong person)
BEGIN
SET
ERROR:  nothing changed: check the ids

$ step 3 B R=..d2 P=..p1 N=1 data_request   (wrong count)
BEGIN
SET
ERROR:  nothing changed: another number of values

$ step 3 C V=..e5 P=..p2 wrong_person   (wrong person)
BEGIN
SET
ERROR:  not_found

$ step 3 A R=..d1 P=..p1 data_request
BEGIN
SET
DO
COMMIT

$ step 3 B R=..d2 P=..p1 N=2 data_request   (the report was already in the Trash)
BEGIN
SET
DO
COMMIT

$ step 3 C V=..e5 P=..p1 wrong_person
BEGIN
SET
 emptied
---------
       1
(1 row)

COMMIT

$ step 4 node ops/purge.ts
ok

$ step 5 R=..d1 V=..e1,..e2
 report | pages
--------+-------
      0 |     0
(1 row)

                  id                  | verification_status | source_deleted | report_gone
--------------------------------------+---------------------+----------------+-------------
 ..e1 | confirmed           | t              | t
 ..e2 | confirmed           | t              | t
(2 rows)

$ step 5 R=..d2 V=..e3,..e4
 report | pages
--------+-------
      0 |     0
(1 row)

 id | verification_status | source_deleted | report_gone
----+---------------------+----------------+-------------
(0 rows)

$ step 5 R=..d3 V=..e5,..e6
 report | pages
--------+-------
      1 |     1
(1 row)

                  id                  | verification_status | source_deleted | report_gone
--------------------------------------+---------------------+----------------+-------------
 ..e6 | confirmed           | f              | f
 ..e5 | rejected            | f              | f
(2 rows)

$ step 5 history V=..e1,..e2 R=(left out)
 count
-------
     2
(1 row)

$ step 5 history V=..e3,..e4 R=..d2
 count
-------
     0
(1 row)

$ step 5 history V=..e5 R=(left out)
 count
-------
     0
(1 row)

$ step 5 history V=..e6 R=(left out)
 count
-------
     1
(1 row)

file of ..d1: HTTP 404
file of ..d2: HTTP 404
file of ..d3: HTTP 206
```
