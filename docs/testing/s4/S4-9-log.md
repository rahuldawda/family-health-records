# S4-9 export log: acceptance contract for the migration (SR-17, STORY-087)

File: `backend/supabase/tests/STORY-087_export_log.test.sql` (22 cases). Migration version `20261221110000` (backend-engineer).
Contract: `activity_log.action` accepts `export` and still accepts the thirteen earlier actions (anything else is refused, 23514). `public.record_export()`: no parameters, returns void, SECURITY DEFINER, empty `search_path`,
EXECUTE for `authenticated` only (revoked from `public` and `anon`). It writes one entry (`group_id` of the caller's family, `actor_account_id` = `auth.uid()`, action `export`, no other column) and raises 42501 for anyone who is not the owner
of a family. Direct inserts into the log stay refused, so nobody can log an export for another person. The app calls it before the first file is fetched (`recordExport('family')`).
Validated against a throwaway migration on a scratch Postgres with real pgTAP: all pass; a version without `export` fails 10 cases, one that lets any role call it fails 5.
