# Restoring the database from a backup (owner guide)

Owner: team lead. Written in slice 1 for OD-001 (19 Dec 2026). Design: ADR-005 and
docs/adr/ADR-encryption-readiness.md (B2, B6, B7).

Every night a GitHub job copies the database, locks the copy with your **public** backup key and
puts it in the Backblaze bucket `db-backups` as `db-YYYY-MM-DD.dump.age`. Copies older than 7 days
are deleted automatically. Only your **private** backup key (the file `fhr-backup-key.txt.age`
and its password) can open a copy. You keep both; the file is in your own Google Drive and on your phone. GitHub can't open the copies, and
neither can we.

This guide has two parts:
- **Part A, every quarter (about 30 minutes):** prove that a real copy opens with your key. Nothing
  in the live app changes.
- **Part B, only in an emergency:** put a copy back into Supabase.

Documents (PDFs and photos) are not in these copies. They live in Cloudflare R2 and Backblaze,
protected only by the 30-day trash (owner decision). Your quarterly "download all my data" export
(OD-003) is their only other copy.

## What you need (set up once)
1. **Your private backup key file** `fhr-backup-key.txt.age`, downloaded from your Google Drive, and the "FHR backup password" that you wrote down.
   Use a computer that only you or your family manage, never one from work: the opened copy holds everyone's health data.
2. **age**, the tool that opens the copies: download it from the official releases page,
   https://github.com/FiloSottile/age/releases, version 1.4.0 or later, the file for your system
   (for Windows, the `windows-amd64` zip). Unzip it into a folder such as `C:\age`.
3. **PostgreSQL tools**, to check the copy: install PostgreSQL from https://www.postgresql.org/download/
   with the **same major version** as the Supabase database (docs/CI.md, "Backup", records the
   version each backup reports). In the installer you only need "Command Line Tools" and
   "PostgreSQL Server". Remember the password the installer asks you to choose; it is only for
   this local copy.
4. Work in a folder on an encrypted disk (on Windows, a BitLocker drive), for example
   `D:\restore`. The opened copy contains everyone's health data.

## Part A: the quarterly check
1. **Download the newest copy.** Sign in to Backblaze, open the bucket `db-backups`, and download
   the newest `db-YYYY-MM-DD.dump.age`. Its date should be today or yesterday. If the newest file is
   older than 2 days, the nightly job is failing: tell the team lead, but carry on with the check.
2. **Open it with your key.** In PowerShell, in your restore folder:
   ```powershell
   C:\age\age.exe -d -i D:\restore\fhr-backup-key.txt.age -o restore.dump db-2027-03-01.dump.age
   ```
   Use your own key path and file name. age asks for the passphrase that protects the key.
   Success: no message, and a new file `restore.dump`. "no identity matched any of the recipients"
   means the copy was locked to a different public key: tell the team lead (the GitHub variable
   `BACKUP_AGE_RECIPIENTS` may not match your key).
3. **Load it into a throwaway local database.**
   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres fhr_restore_check
   & "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" -U postgres -d fhr_restore_check --no-owner --no-privileges restore.dump
   ```
   Replace `17` with your PostgreSQL version. Warnings about roles or extensions that exist only
   on Supabase are expected; the command finishing is what matters.
4. **Look at it.**
   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -d fhr_restore_check -c "select count(*) from supabase_migrations.schema_migrations;"
   ```
   A number above 0 means the copy holds the app's database. From slice 3 on, the team lead adds
   one or two more checks here (for example, the number of profiles).
5. **Clean up.**
   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\dropdb.exe" -U postgres fhr_restore_check
   Remove-Item restore.dump
   ```
   Keep the downloaded `.age` file only if you want to; it is useless without your key.
6. **Record it.** Add one line to docs/STATUS.md (or tell the team lead): the date, "quarterly
   restore check passed" or what failed. Never paste counts, names or any data.

## Part B: emergency restore into Supabase
Do this only with the team lead, after something has gone wrong with the live database.
1. **Stop the jobs.** In GitHub → Actions, disable `backup.yml` and `purge.yml`, so a bad night
   doesn't replace the newest good copy, and nothing is purged while you restore.
2. Do Part A steps 1 to 4 with the newest **good** copy. Don't do step 5 yet. Use only a copy that is still in the bucket, or one at most 30 days old: the markers that
   step 6 needs are not kept for longer than that. For an older copy, stop and ask the team lead.
3. **Restore into Supabase**, through the session pooler (the same connection string as the
   GitHub secret `SUPABASE_DB_POOLER_URL`; copy it from Supabase → Connect → Session pooler):
   ```powershell
   & "C:\Program Files\PostgreSQL\17\bin\pg_restore.exe" --clean --if-exists --no-owner -d "<session pooler connection string>?sslmode=verify-full&sslrootcert=<path to the certificate>" restore.dump
   ```
   The last part makes sure the whole database travels encrypted and only to Supabase. The certificate file is the one Supabase offers in its database settings
   (SSL); download it first. In the path, write `/` rather than `\`.
   Keep the permissions in the copy: do **not** add `--no-privileges` here (it is only for the local
   check in Part A). Without them, Supabase would hand every restored table and function to
   signed-out visitors. The team lead may give you a narrower command (for example, only the app's
   tables) depending on what went wrong. Database role passwords are not in backups; reset them in
   Supabase if asked.
4. **Check the permissions before anyone uses the app.** The team lead runs the database test
   suite (`supabase test db` against the restored project). Every test must pass; a failure means
   someone could see data they should not, so the app stays closed until it is fixed.
5. **Sign everyone out.** The copy brings back sign-ins that were ended after it was made (for
   example a lost phone). The team lead ends every session and rotates the sign-in signing key in
   Supabase; everyone then signs in again.
6. **Replay deletions.** People deleted, withdrawn or refused after the copy was taken are back in the database, and must be removed again before anyone uses the app (security requirement SR-70).
   The team lead runs this step. It needs Node (the version in `.nvmrc`), `psql` and `aws` on the computer, and the repository.
   First bring the restored database up to the newest migrations. Then set these in the shell, not in a file: `RESTORE_TARGET_URL` (the restored database; there is no default; anything not on this computer must end in
   `?sslmode=verify-full&sslrootcert=<path to the certificate>` as in step 3, or it is refused as `config_missing`),
   `RESTORE_DUMP_KEY` (the name of the copy you restored, `db-YYYY-MM-DD.dump.age`), `B2_S3_ENDPOINT`, `B2_REGION`, `B2_BACKUP_BUCKET`, `B2_USAGE_KEY_ID` and `B2_USAGE_APPLICATION_KEY`.
   The two key values are **not** the ones kept in GitHub: that key only lists, and this step must also read the markers.
   - **The owner makes a key for this restore, just before this step.** With the B2 command-line tool (docs/OWNER_RELEASE_SETUP.md, group 2, steps 3 and 7):
     `.\b2.exe account authorize`, then `.\b2.exe key create --bucket db-backups fhr-restore listFiles,readFiles` (read and list, nothing else), then
     `.\b2.exe account clear`. It prints the key id and the key once: they go in `B2_USAGE_KEY_ID` and `B2_USAGE_APPLICATION_KEY` here, and nowhere else.
   - **Right after the restore** the owner deletes the key `fhr-restore` on Backblaze → Application Keys.
   - First run `node ops/restore.ts`. This is a **dry run**: nothing is changed. It prints `PASS dry_run` and what it would do: `NOTE would_finish_refusals`,
     `would_delete_accounts`, `would_delete_profiles`, or nothing. The owner confirms before the next step.
   - Then run `node ops/restore.ts --apply`. `PASS`: carry on.
   - `NOTE decided_without_marker`: the copy holds a deletion that no marker confirms (an open deletion request, or a withdrawn profile): it may have been cancelled or undone
     after the copy was made. The deletion job **would carry it out, for good**. Do not enable `purge.yml` until the owner has settled each one. The team lead finds them in
     the database (open rows of `deletion_requests`; profiles whose consent is withdrawn) and, with the owner, cancels or confirms each. In the same talk settle the Trash
     (items restored after the copy are in it again and are removed 30 days after they were put there) and unfinished uploads.
   - `NOTE run_deletion_job`: withdrawn profiles are claimed and hidden, their files and rows are not gone yet. **Only after `decided_without_marker` is settled** (if it was
     printed), enable `purge.yml` again in GitHub Actions (step 1 disabled it), run it once after the Edge Functions point at the restored database, and check that it is
     green **before** reopening the app.
   - `NOTE family_without_owner`: a family's owner was among the deleted. Tell the team lead before reopening.
   - `FAIL` and a word: **keep the app closed**. Nothing was changed. `listing_unreadable`: the bucket or a marker could not be read. `bucket_unexpected`: wrong bucket.
     `marker_malformed`: an object under `tombstones/` is not as the app writes it; look at it in the Backblaze console. `copy_too_old`: the copy is more than 30 days old, so markers may be gone:
     stop and ask the team lead. `marker_conflict`: a marker says a person was removed
     before the copy was taken, but the copy still holds them: find out why before doing anything. `schema_too_old`: apply the migrations first.
     `config_missing`: a value above is not set or the connection would not be checked. `database_failed`: the database refused or could not be reached.
   - Never cancel a deletion by hand in the database from day 7 on: its marker stays, and a restore would delete that account. If it was done, delete every version of
     that marker in the Backblaze console before the replay.
   - **The replay does not redo everything.** Other changes made after the copy was taken come back undone: a consent withdrawal that had not yet reached day 7 (the
     managed person looks consented again), a login moved to a new Google account (`docs/ops/NEW_GOOGLE_ACCOUNT.md`), a removed member, a revoked invite, an item deleted for good from Trash, a change of role or owner. The team lead asks the
     owner what was changed since the date of the copy and redoes each one before reopening.
   - **Nothing closes the app by itself.** From step 3 until the restore is finished, the owner tells the family not to open it.
   - **Before reopening, check that a login still accepts one Google account only:** the three checks at the end of `docs/ops/NEW_GOOGLE_ACCOUNT.md`. A copy put back without
     that rule looks completely normal, and the counts of Part A do not show it.
7. **Rotate secrets:** change the database password, `JOB_SECRET`, and any key that might have
   been involved, then update them in GitHub and Supabase (docs/OWNER_SETUP.md lists where
   each lives).
8. **Restart the jobs** you disabled in step 1, then do Part A step 5 (clean up) and record the
   restore in docs/STATUS.md (date and outcome only).

## Things that should never happen
- Your private key file in GitHub, Supabase, a chat, an email or a cloud drive.
- A plain `restore.dump` left on a computer after the check.
- Any number, name or table contents pasted into GitHub (issues, pull requests or logs are public).
