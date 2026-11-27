-- Admin account for MeetMind: one management login for your team that can READ every account's
-- profile, leads, recordings (with their analysis and audio) and follow-ups. It cannot change or
-- delete anything; each account keeps full control of its own data.
--
-- Run once in the Supabase dashboard (SQL Editor -> New query -> paste -> Run), after
-- profiles.sql, leads.sql and recordings.sql. It is safe to run again.
-- Then choose the admin login with step 3 at the bottom.

-- ---------------------------------------------------------------------------
-- 1. Every profile has a role: 'staff' (everyone who signs up) or 'admin' (the one management login)
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists role text not null default 'staff';

alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check check (role in ('staff', 'admin'));

-- There is only ever one admin account
create unique index if not exists profiles_single_admin on public.profiles (role) where role = 'admin';

-- Is the signed-in user the admin? Runs with the owner's rights so it can read profiles
-- without going through (and looping on) the profiles policies below.
create or replace function public.is_admin() returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- Users may edit their own name and phone, but not their role. The role is changed here in the
-- SQL editor (where there is no signed-in user), never from the app.
create or replace function public.protect_profile_role() returns trigger
language plpgsql
as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    raise exception 'The role of an account can only be changed in the Supabase SQL editor.';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_role on public.profiles;
create trigger profiles_protect_role before update on public.profiles
  for each row execute function public.protect_profile_role();

-- New accounts always start as staff, whatever the signup form sends
create or replace function public.force_staff_role() returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.role := 'staff';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_force_staff_role on public.profiles;
create trigger profiles_force_staff_role before insert on public.profiles
  for each row execute function public.force_staff_role();

-- ---------------------------------------------------------------------------
-- 2. The admin can read everything (these add to the existing "own rows" policies; there are
--    no admin insert, update or delete policies, so the admin cannot change anyone's data)
-- ---------------------------------------------------------------------------
drop policy if exists "Admins read all profiles" on public.profiles;
create policy "Admins read all profiles" on public.profiles
  for select to authenticated using (public.is_admin());

drop policy if exists "Admins read all leads" on public.leads;
create policy "Admins read all leads" on public.leads
  for select to authenticated using (public.is_admin());

drop policy if exists "Admins read all recordings" on public.recordings;
create policy "Admins read all recordings" on public.recordings
  for select to authenticated using (public.is_admin());

drop policy if exists "Admins read all follow-ups" on public.follow_ups;
create policy "Admins read all follow-ups" on public.follow_ups
  for select to authenticated using (public.is_admin());

-- The admin can play any recording's audio
drop policy if exists "Admins read all audio" on storage.objects;
create policy "Admins read all audio" on storage.objects
  for select to authenticated
  using (bucket_id = 'recording-audio' and public.is_admin());

-- ---------------------------------------------------------------------------
-- 3. Choose the admin login. Sign that account up in the app first (like any user), then put
--    its email below and run just this statement. Sign out and back in to open the admin console.
-- ---------------------------------------------------------------------------
-- update public.profiles set role = 'admin' where email = 'admin@your-company.com';

-- To move the admin to a different login later, demote the current one first:
-- update public.profiles set role = 'staff' where role = 'admin';
-- update public.profiles set role = 'admin' where email = 'new-admin@your-company.com';

-- To see who is what:
-- select full_name, email, role, created_at from public.profiles order by created_at;
