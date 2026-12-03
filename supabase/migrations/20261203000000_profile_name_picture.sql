-- =============================================================================
-- Chronovault — a name and a picture for each account
--
-- Friends are to see who invited them and who sends them music ("Anna
-- invited you"), not an email address. A profile gains:
-- - `display_name`: the name friends see, 1–60 characters, trimmed; null
--   for the name Google gave the account, or else the part of the email
--   before the @;
-- - `avatar_path`: a picture the owner uploaded, in the `avatars` bucket
--   (<user_id>/<uuid>.webp); null for the Google account's picture, if any,
--   or the initials.
-- Owners change these two columns of their own row only: a column grant and
-- a policy that asks for the owner role, so the role stays unwritable and a
-- listener writes nothing (their name, for an owner, is the one the owner
-- gave them).
--
-- The `avatars` bucket is public: the invitation page shows the owner's
-- picture to a friend who has no account yet, and a public address needs no
-- signing. Each upload takes a new name, so a cached address never shows an
-- old picture for a new one; the server deletes the one it replaces, which
-- needs the read policy below (Storage reads a file before deleting it).
-- No update policy: nothing is overwritten.
--
-- Google's name and picture are read from auth.identities, what Google sent,
-- never from user_metadata, which every user can edit. private.profile_card
-- puts a user's name and picture together; get_profile gives the signed-in
-- user theirs, and get_invitation and get_friendships now give the owner's
-- with the friend's.
-- =============================================================================

alter table public.profiles
  add column display_name text
    check (display_name is null or (char_length(display_name) between 1 and 60 and display_name = btrim(display_name))),
  add column avatar_path text
    check (avatar_path is null or avatar_path ~ ('^' || user_id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'));

create policy "profiles: owners update own"
  on public.profiles for update
  to authenticated
  using (user_id = (select auth.uid()) and (select private.is_owner()))
  with check (user_id = (select auth.uid()) and (select private.is_owner()));

grant update (display_name, avatar_path) on table public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- The pictures: WebP up to 3 MB, as covers (app/lib/image.ts makes both)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 3145728, array['image/webp'])
on conflict (id) do nothing;

create policy "avatars: read own folder"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "avatars: upload into own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and name ~ ('^' || (select auth.uid())::text
                || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$')
    and (select private.is_owner())
  );

create policy "avatars: delete in own folder"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select private.is_owner())
  );

-- -----------------------------------------------------------------------------
-- A user's name and picture, as anyone shown them sees them. Security
-- definer: it reads auth.users and auth.identities. Called only by the
-- functions below, never by a user.
-- -----------------------------------------------------------------------------
create function private.profile_card(p_user uuid)
returns table (name text, avatar_path text, google_picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(
      p.display_name,
      left(nullif(btrim(g.identity_data ->> 'full_name'), ''), 60),
      left(nullif(btrim(g.identity_data ->> 'name'), ''), 60),
      split_part(u.email, '@', 1)
    ),
    p.avatar_path,
    g.identity_data ->> 'picture'
  from auth.users u
  join public.profiles p on p.user_id = u.id
  left join lateral (
    select i.identity_data from auth.identities i
    where i.user_id = u.id and i.provider = 'google'
    order by i.created_at
    limit 1
  ) g on true
  where u.id = p_user;
$$;

revoke all on function private.profile_card(uuid) from public, anon, authenticated;

-- get_profile: the signed-in user's own name and picture.
create function public.get_profile()
returns table (name text, avatar_path text, google_picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, c.avatar_path, c.google_picture
  from private.profile_card((select auth.uid())) c;
$$;

-- get_invitation: as before, with who invited the friend.
drop function public.get_invitation(text);
create function public.get_invitation(p_code text)
returns table (name text, owner_name text, owner_avatar_path text, owner_google_picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name, c.name, c.avatar_path, c.google_picture
  from public.friends f
  cross join lateral private.profile_card(f.owner_id) c
  where f.invite_code = p_code
    and f.invite_expires_at > now();
$$;

-- get_friendships: as before, with each owner's name and picture.
drop function public.get_friendships();
create function public.get_friendships()
returns table (name text, approved boolean, owner_name text, owner_avatar_path text, owner_google_picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name, f.approved_at is not null, c.name, c.avatar_path, c.google_picture
  from public.friends f
  cross join lateral private.profile_card(f.owner_id) c
  where f.user_id = (select auth.uid())
  order by f.created_at;
$$;

revoke all on function public.get_profile() from public, anon, authenticated;
revoke all on function public.get_invitation(text) from public, anon, authenticated;
revoke all on function public.get_friendships() from public, anon, authenticated;

grant execute on function public.get_profile() to authenticated;
grant execute on function public.get_invitation(text) to anon, authenticated;
grant execute on function public.get_friendships() to authenticated;
