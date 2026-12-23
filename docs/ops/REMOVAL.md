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
Reply to the asker within 7 days of the day the request arrived. Within 30 days of that day, remove it, or write why not (for
example: the person who decides did not confirm).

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
   where id = v_report and profile_id = v_profile and status = 'ready' and deleted_at is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'nothing changed: check the ids'; end if;
  perform public.erase_reading(id, v_profile, v_code) from public.lab_values
   where document_id = v_report and profile_id = v_profile and verification_status = 'rejected';
end $$;
commit;
```
It must end without an error. A report already in the Trash is refused (tell the team lead). The back-dated time puts it past the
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
   where id = v_report and profile_id = v_profile and status = 'ready' and deleted_at is null;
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

23 Dec 2026, local stack, made-up data from the pgTAP fixtures plus a few extra values, MinIO standing in for R2 and B2. The SQL
blocks above were run as written through `psql -U postgres` (what the SQL Editor connects as), with made-up ids put in: first six
runs that must change nothing (wrong person, wrong count, a placeholder left in), then the real ones, then A a second time.

```
supabase start --workdir <local workdir> -x studio,imgproxy,logflare,vector,realtime,storage-api,postgres-meta,mailpit,supavisor
bash scripts/ci/minio.sh start --functions-env <file> --test-env <file>
bash scripts/ci/serve-functions.sh
```

Ids are shortened to `..xxx`.

```
$ step find_report R=..0d1
id                  | status | storage_provider |              object_key              |              profile_id              |             uploaded_by              |          created_at           | page_count | deleted_at
--------------------------------------+--------+------------------+--------------------------------------+--------------------------------------+--------------------------------------+-------------------------------+------------+------------
 ..0d1 | ready  | r2               | 4ace5da0-f927-4928-9e40-1f1b83a6e657 | ..0c3 | ..0a3 | 2026-12-23 17:04:54.854575+00 |            |
(1 row)
$ step find_values R=..0d1
id                  |              profile_id              | page_no | from_top | from_left | verification_status | source_deleted
--------------------------------------+--------------------------------------+---------+----------+-----------+---------------------+----------------
 ..0e1 | ..0c3 |       1 |    0.200 |     0.100 | confirmed           | f
 ..f12 | ..0c3 |       1 |    0.400 |     0.100 | confirmed           | f
 ..f11 | ..0c3 |       1 |    0.400 |     0.100 | confirmed           | f
 ..f13 | ..0c3 |       1 |          |           | pending             | f
(4 rows)
state start: d1 live, d2 live, d5 live | rejected values: 0
$ step C V=..f11 P=..0c4
BEGIN
SET
ERROR:  nothing changed: check the ids
$ step C V=<VALUE ID> P=..0c3
BEGIN
SET
ERROR:  invalid input syntax for type uuid: "<VALUE ID>"
$ step B R=..0d2 P=..0c4 N=2
BEGIN
SET
ERROR:  nothing changed: check the ids
$ step B R=..0d2 P=..0c3 N=1
BEGIN
SET
ERROR:  nothing changed: another number of values
$ step A R=..0d1 P=..0c4
BEGIN
SET
ERROR:  nothing changed: check the ids
$ step A R=<REPORT ID> P=..0c3
BEGIN
SET
ERROR:  invalid input syntax for type uuid: "<REPORT ID>"
state after six wrong runs: d1 live, d2 live, d5 live | rejected values: 0
$ step C V=..f11 P=..0c3
BEGIN
SET
DO
COMMIT
$ step B R=..0d2 P=..0c3 N=2
BEGIN
SET
DO
COMMIT
$ step A R=..0d1 P=..0c3
BEGIN
SET
DO
COMMIT
$ step A R=..0d5 P=..0c4
BEGIN
SET
DO
COMMIT
$ step A R=..0d1 P=..0c3
BEGIN
SET
ERROR:  nothing changed: check the ids
$ node ops/purge.ts
ok
$ step check R=..0d1 V=..0e1,..f11,..f12,..f13
report | pages
--------+-------
      0 |     0
(1 row)

                  id                  | verification_status | source_deleted | report_gone
--------------------------------------+---------------------+----------------+-------------
 ..0e1 | confirmed           | t              | t
 ..f12 | confirmed           | t              | t
(2 rows)
$ step check R=..0d2 V=..0e2,..f21
report | pages
--------+-------
      0 |     0
(1 row)

 id | verification_status | source_deleted | report_gone
----+---------------------+----------------+-------------
(0 rows)
$ step check R=..0d5 V=..0e5
report | pages
--------+-------
      0 |     0
(1 row)

                  id                  | verification_status | source_deleted | report_gone
--------------------------------------+---------------------+----------------+-------------
 ..0e5 | confirmed           | t              | t
(1 row)
file d1 r2: HEAD 404
file d2 r2: HEAD 404
file d5 b2: HEAD 404
$ step C on a value whose report is already purged, then what is left in the row
$ step C V=..0e5 P=..0c4
BEGIN
SET
DO
COMMIT
rejected|t|t
```

**Not rehearsed:** the hosted SQL Editor and whether it allows `set local role service_role` and `do` blocks; the Run workflow
button (the same script, `node ops/purge.ts`, was run); real R2 and Backblaze (MinIO here keeps no old versions); doing a removal
again after a restore. The last line shows that the row left by C holds no value, unit, marker, position, date or text.
