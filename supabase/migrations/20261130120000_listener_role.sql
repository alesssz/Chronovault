-- =============================================================================
-- Chronovault — owners and listeners
--
-- Friends are to have accounts of their own: accounts that receive what an
-- owner sends them and can do nothing else. Sign-ups will then be open to
-- Google, so anyone with a Google account can make one: what keeps such an
-- account away from uploads and libraries is its role, not the sign-up.
-- This migration adds the role and makes every write depend on it; nothing
-- changes for the accounts that exist today, which all become owners.
--
-- - `profiles`: one row per user, made by a trigger on every new user as a
--   listener, whoever makes the user. Users read their own row and write
--   none: no insert or update grant, so nobody gives themselves a role. The
--   role is never read from `user_metadata`, which every user can edit.
-- - `private.is_owner()`: the signed-in user is an owner. Every insert,
--   update and delete policy of `public` and of `storage.objects` now asks
--   for it on top of its own rule (rewritten here unchanged otherwise), so a
--   listener writes nothing even through the Data API with their session.
--   supabase/tests/database/listener_role.test.sql fails if a write policy
--   added later forgets it. The read policies stay: a listener owns no rows.
-- - `hook_before_user_created`: Supabase Auth's Before User Created hook,
--   refusing a new account that does not come from Google. It does nothing
--   until it is switched on (Authentication → Hooks in production; off in
--   the local stack, whose e2e tests sign up by email).
-- =============================================================================

create type public.account_role as enum ('owner', 'listener');

create table public.profiles (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  role       public.account_role not null default 'listener',
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own"
  on public.profiles for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Reading only: the server reads the role with the user's own session.
grant select on table public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- Every new user is a listener. Security definer: Supabase Auth inserts the
-- user as its own role, which may not write `public`. Not callable by anyone
-- (a trigger fires whatever the privileges of the user).
-- -----------------------------------------------------------------------------
create function private.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;

revoke all on function private.create_profile() from public, anon, authenticated;

create trigger profiles_create
  after insert on auth.users
  for each row execute function private.create_profile();

-- The accounts made so far are the owners of their libraries.
insert into public.profiles (user_id, role)
select id, 'owner' from auth.users;

-- -----------------------------------------------------------------------------
-- The role check of the write policies. Invoker: it reads the user's own
-- profile, which "profiles: read own" allows.
-- -----------------------------------------------------------------------------
create function private.is_owner()
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = 'owner'
  );
$$;

revoke all on function private.is_owner() from public, anon, authenticated;
grant execute on function private.is_owner() to authenticated;

-- -----------------------------------------------------------------------------
-- Every write policy asks for the owner role. Each keeps its rule as it was;
-- `(select …)` makes Postgres evaluate the role once per statement, not per row.
-- -----------------------------------------------------------------------------
alter policy "tracks: insert own" on public.tracks
  with check (user_id = (select auth.uid()) and (select private.is_owner()));
alter policy "tracks: update own" on public.tracks
  using (user_id = (select auth.uid()) and (select private.is_owner()))
  with check (user_id = (select auth.uid()) and (select private.is_owner()));
alter policy "tracks: delete own" on public.tracks
  using (user_id = (select auth.uid()) and (select private.is_owner()));

alter policy "playlists: insert own" on public.playlists
  with check (user_id = (select auth.uid()) and (select private.is_owner()));
alter policy "playlists: update own" on public.playlists
  using (user_id = (select auth.uid()) and (select private.is_owner()))
  with check (user_id = (select auth.uid()) and (select private.is_owner()));
alter policy "playlists: delete own" on public.playlists
  using (user_id = (select auth.uid()) and (select private.is_owner()));

alter policy "playlist tracks: insert own" on public.playlist_tracks
  with check (
    private.owns_playlist(playlist_id)
    and exists (
      select 1 from public.tracks t
      where t.id = playlist_tracks.track_id and t.user_id = (select auth.uid())
    )
    and (select private.is_owner())
  );
alter policy "playlist tracks: delete own" on public.playlist_tracks
  using (private.owns_playlist(playlist_id) and (select private.is_owner()));

alter policy "subgenres: insert own" on public.subgenres
  with check (user_id = (select auth.uid()) and (select private.is_owner()));
alter policy "subgenres: update own" on public.subgenres
  using (user_id = (select auth.uid()) and (select private.is_owner()))
  with check (user_id = (select auth.uid()) and (select private.is_owner()));
alter policy "subgenres: delete own" on public.subgenres
  using (user_id = (select auth.uid()) and (select private.is_owner()));

alter policy "feedback seen: insert own groups" on public.feedback_seen
  with check (private.owns_playlist(playlist_id) and (select private.is_owner()));
alter policy "feedback seen: update own groups" on public.feedback_seen
  using (private.owns_playlist(playlist_id) and (select private.is_owner()))
  with check (private.owns_playlist(playlist_id) and (select private.is_owner()));

alter policy "storage: upload into own folder" on storage.objects
  with check (
    bucket_id = 'covers'
    and name ~ ('^' || (select auth.uid())::text
                || '/(playlists/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$')
    and (select private.is_owner())
  );
alter policy "storage: overwrite in own folder" on storage.objects
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner())
  )
  with check (
    bucket_id = 'covers'
    and name ~ ('^' || (select auth.uid())::text
                || '/(playlists/)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$')
    and (select private.is_owner())
  );
alter policy "storage: delete in own folder" on storage.objects
  using (
    bucket_id = 'covers'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner())
  );

-- -----------------------------------------------------------------------------
-- Before User Created hook: new accounts from Google only, so the password
-- and emailed-link sign-ups stay shut while sign-ups are open. It never runs
-- for an existing user (an owner signing in with Google joins their account).
--
-- In `public` rather than `private`: that is where it was tried with the
-- dashboard's Hooks page. Supabase Auth calls it as supabase_auth_admin,
-- the only role allowed to; the API roles may not, so it is not reachable
-- through the Data API. It reads the event and writes nothing: a table it
-- touched would need a grant and a policy for supabase_auth_admin, and a hook
-- that fails refuses every sign-up, Google's too.
-- -----------------------------------------------------------------------------
create function public.hook_before_user_created(event jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when event -> 'user' -> 'app_metadata' ->> 'provider' = 'google' then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'New accounts are made with Google only.'
    ))
  end;
$$;

revoke all on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
