-- STORY-098 AC8 with STORY-088: a marker is written for a request the job has listed, so "Keep my account" closes a little before the job can list it (30 seconds).
begin;
select plan(5);
\ir fixtures/rls_fixture.psql

create function pg_temp.cancel(p_age interval) returns text language plpgsql as $f$
declare r text; m text;
begin
  delete from public.deletion_requests where account_id = '00000000-0000-0000-0000-0000000000a3';
  insert into public.deletion_requests (account_id, requested_at, due_by, channel) values ('00000000-0000-0000-0000-0000000000a3', now() - p_age, now() + interval '23 days', 'app');
  perform pg_temp.act('00000000-0000-0000-0000-0000000000a3');
  begin select public.cancel_my_deletion()::text into r; exception when others then get stacked diagnostics m = message_text; r := 'err:' || m; end;
  reset role;
  return r;
end $f$;
create function pg_temp.open_requests() returns int language sql as $f$
  select count(*)::int from public.deletion_requests where account_id = '00000000-0000-0000-0000-0000000000a3' and completed_at is null and cancelled_at is null $f$;

select is(pg_temp.cancel(interval '7 days' - interval '29 seconds'), 'err:cancel_window_closed', 'STORY-098 AC8 29 seconds before day 7 the request can no longer be cancelled');
select is(pg_temp.open_requests(), 1, 'STORY-098 AC8 and the refused cancel leaves it open');
select is(pg_temp.cancel(interval '7 days' - interval '31 seconds'), 'true', 'STORY-098 AC8 31 seconds before day 7 it still can');
select is(pg_temp.open_requests(), 0, 'STORY-098 AC8 and then it is not open');
select is(pg_temp.cancel(interval '7 days'), 'err:cancel_window_closed', 'STORY-098 AC8 at day 7 it cannot');

select * from finish();
rollback;
