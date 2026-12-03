-- Apply before deploying approval-gated registration. Safe to rerun.
begin;

create table if not exists public.account_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.account_access enable row level security;
revoke all on table public.account_access from public, anon, authenticated;
grant select on table public.account_access to authenticated, service_role;

-- A learner can check their own status, but can never approve themselves.
drop policy if exists account_access_read_own on public.account_access;
create policy account_access_read_own on public.account_access
  for select to authenticated using ((select auth.uid()) = user_id);

create or replace function public.register_account_access()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.account_access(user_id, email, approved)
    values (new.id, coalesce(new.email, ''), false)
    on conflict (user_id) do update set email = excluded.email;
  return new;
end;
$$;
revoke all on function public.register_account_access() from public, anon, authenticated;

drop trigger if exists register_practice_account_access on auth.users;
create trigger register_practice_account_access
  after insert or update of email on auth.users
  for each row execute function public.register_account_access();

-- Existing users already had access. Preserve it; do not change pending rows on reruns.
-- Creating the trigger first locks out concurrent user inserts until this transaction ends.
insert into public.account_access(user_id, email, approved)
  select id, coalesce(email, ''), true from auth.users
  on conflict (user_id) do nothing;

commit;
