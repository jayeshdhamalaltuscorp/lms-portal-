-- =====================================================================
-- 0002: table privileges for the Supabase API roles.
--
-- Newer Supabase projects no longer grant table access to the API roles
-- automatically. Without this file every query fails with
-- "permission denied for table …" (even with the secret key).
--
-- Safe to run more than once. Run it after 0001_init.sql.
-- =====================================================================

grant usage on schema public to anon, authenticated, service_role;

-- Browser / signed-in users: READ only. Row Level Security still decides
-- which rows each user can see (e.g. questions stay admin-only).
grant select on all tables in schema public to anon, authenticated;

-- Server (secret key): full access. Used only by the API routes after the
-- caller has been authenticated and authorised.
grant all privileges on all tables    in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;

-- Used inside the RLS policies, so the API roles must be able to call it.
grant execute on function public.is_admin() to anon, authenticated, service_role;

-- Same rules for tables added by future migrations.
alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant all privileges on tables to service_role;
alter default privileges in schema public grant all privileges on sequences to service_role;

-- Backfill: create a profile for anyone who signed up before the
-- on_auth_user_created trigger existed.
insert into public.profiles (id, email, full_name, avatar_url)
select
  u.id,
  coalesce(u.email, ''),
  left(coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name', ''), 100),
  u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
on conflict (id) do nothing;
