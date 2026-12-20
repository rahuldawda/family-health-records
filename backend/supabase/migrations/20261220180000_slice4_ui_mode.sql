-- Slice 4, PR S4-1 (backend half): the person chooses how the app looks (STORY-072 AC1-4, AC6). Forward-only.
-- accounts.ui_mode already exists (default 'standard') and clients cannot write accounts, so the one write path is this function. It acts on the caller's
-- own account (auth.uid()) and takes no account id, so nobody can set another account's look, the owner included. No activity entry: the story asks for none.

-- null until the person has chosen at setup. ui_mode alone cannot say "not chosen yet" because it defaults to 'standard' and no default may be pre-selected
-- (STORY-072 AC1). No default on the column.
alter table public.accounts add column ui_mode_chosen_at timestamptz;

-- Idempotent: the same call twice leaves the same state. The first call sets ui_mode_chosen_at; later calls keep it.
-- Errors are fixed codes: 42501 `unauthorized` (no signed-in account or no account row), P0001 `invalid_ui_mode` (anything but exactly 'standard' or 'calm').
create function public.set_my_ui_mode(p_mode text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'unauthorized' using errcode = '42501'; end if;
  if p_mode is null or p_mode not in ('standard', 'calm') then raise exception 'invalid_ui_mode' using errcode = 'P0001'; end if;
  update public.accounts
     set ui_mode = p_mode,
         ui_mode_chosen_at = coalesce(ui_mode_chosen_at, now())
   where id = v_uid;
  if not found then raise exception 'unauthorized' using errcode = '42501'; end if;
end
$$;
revoke all on function public.set_my_ui_mode(text) from public, anon;
grant execute on function public.set_my_ui_mode(text) to authenticated;
