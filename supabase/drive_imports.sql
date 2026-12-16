-- Google Drive imports for MeetMind: which recordings from the shared Drive folder have been taken in.
-- Run once in the Supabase dashboard (SQL Editor -> New query -> paste -> Run), after recordings.sql.
--
-- Every signed-in user sees every row, so a file imported by one person stops being offered to the
-- others. Whoever imports a file owns the recording it becomes.

create table if not exists public.drive_imports (
  file_id       text primary key,                                    -- the Google Drive file id
  file_name     text not null,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status        text not null default 'importing',                   -- importing | imported | skipped | failed
  recording_id  text,                                                -- the recording it became
  error         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists drive_imports_set_updated_at on public.drive_imports;
create trigger drive_imports_set_updated_at before update on public.drive_imports
  for each row execute function public.set_updated_at();

alter table public.drive_imports enable row level security;

drop policy if exists "Signed-in users see every Drive import" on public.drive_imports;
create policy "Signed-in users see every Drive import" on public.drive_imports
  for select to authenticated using (true);

drop policy if exists "Users record their own Drive imports" on public.drive_imports;
create policy "Users record their own Drive imports" on public.drive_imports
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "Users update their own Drive imports" on public.drive_imports;
create policy "Users update their own Drive imports" on public.drive_imports
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "Users delete their own Drive imports" on public.drive_imports;
create policy "Users delete their own Drive imports" on public.drive_imports
  for delete to authenticated using (user_id = auth.uid());

-- Takes a file for the signed-in user, so two people pressing Import at once can't both import it.
-- Returns true if the file is now theirs. An import that was started but never finished (its tab was
-- closed) can be taken over after 15 minutes, and a failed one at any time.
create or replace function public.claim_drive_import(p_file_id text, p_file_name text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  claimed text;
begin
  if auth.uid() is null then
    return false;
  end if;
  insert into public.drive_imports (file_id, file_name, user_id, status)
  values (p_file_id, left(p_file_name, 300), auth.uid(), 'importing')
  on conflict (file_id) do update
    set user_id = auth.uid(), status = 'importing', error = null, recording_id = null, updated_at = now()
    where public.drive_imports.status = 'failed'
       or (public.drive_imports.status = 'importing' and public.drive_imports.updated_at < now() - interval '15 minutes')
  returning file_id into claimed;
  return claimed is not null;
end;
$$;

revoke all on function public.claim_drive_import(text, text) from public, anon;
grant execute on function public.claim_drive_import(text, text) to authenticated;

-- Make the new table and function visible to the app straight away
notify pgrst, 'reload schema';
