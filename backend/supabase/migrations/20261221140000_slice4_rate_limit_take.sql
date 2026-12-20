-- Slice 4, PR S4-9 (sign-export): an atomic "take n of a limit" counter, so two parallel calls cannot both pass the cap (security review L-51-1). Forward-only.
-- Reuses rate_limit_hits (key_hash, window_start, hits). Not in the `app` schema: the Edge Function reaches it through PostgREST, which exposes `public` only. service_role only.
-- True and the count raised by p_n when hits + p_n <= p_limit; false and nothing changed otherwise (also for p_n < 0, p_n > p_limit, a null argument). One statement decides and writes,
-- so the check cannot be passed by a second call that read the old count.
create function public.rate_limit_take(p_key_hash bytea, p_n integer, p_limit integer, p_window_start timestamptz)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_taken boolean;
begin
  if p_key_hash is null or p_n is null or p_limit is null or p_window_start is null or p_n < 0 or p_n > p_limit then return false; end if;
  insert into public.rate_limit_hits as r (key_hash, window_start, hits) values (p_key_hash, p_window_start, p_n)
  on conflict (key_hash, window_start) do update set hits = r.hits + excluded.hits where r.hits + excluded.hits <= p_limit
  returning true into v_taken;
  return coalesce(v_taken, false);
end
$$;
revoke all on function public.rate_limit_take(bytea, integer, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.rate_limit_take(bytea, integer, integer, timestamptz) to service_role;
