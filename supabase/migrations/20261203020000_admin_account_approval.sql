-- The administrative account uses the server-only key after identity checks.
-- This grant adds no permissions for anon or authenticated browser clients.
begin;
grant select on table public.account_access to service_role;
grant update (approved) on table public.account_access to service_role;
commit;
