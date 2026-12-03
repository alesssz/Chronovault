-- =============================================================================
-- Chronovault — a tagline and a bio, and when the account was made
--
-- The profile becomes a page friends see a version of: under the owner's
-- name, a tagline (up to 80 characters, one line: "Chronovault · history in
-- music") and a bio (up to 1000, a few paragraphs). Both are trimmed, never empty
-- (null for none), and like the name and picture an owner changes them on
-- their own row only: a column grant, under the update policy that asks for
-- the owner role (…_profile_name_picture.sql).
--
-- private.profile_card now gives them too, and get_profile the date the
-- account was made ("Member since", shown to the user alone); get_invitation
-- and get_friendships pass the owner's tagline and bio to friends. Their
-- return types change, so each is dropped and made again, with its grants.
-- =============================================================================

alter table public.profiles
  add column tagline text
    check (tagline is null or (char_length(tagline) between 1 and 80 and tagline = btrim(tagline) and tagline !~ '[\n\r]')),
  add column bio text
    check (bio is null or (char_length(bio) between 1 and 1000 and bio = btrim(bio)));

grant update (tagline, bio) on table public.profiles to authenticated;

-- The functions that read the card first, then the card itself.
drop function public.get_profile();
drop function public.get_invitation(text);
drop function public.get_friendships();
drop function private.profile_card(uuid);

-- -----------------------------------------------------------------------------
-- A user's name, tagline, bio and picture, as anyone shown them sees them.
-- Security definer: it reads auth.users and auth.identities. Called only by
-- the functions below, never by a user.
-- -----------------------------------------------------------------------------
create function private.profile_card(p_user uuid)
returns table (name text, tagline text, bio text, avatar_path text, google_picture text)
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
    p.tagline,
    p.bio,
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

-- get_profile: the signed-in user's own card, and when the account was made.
create function public.get_profile()
returns table (name text, tagline text, bio text, avatar_path text, google_picture text, member_since timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select c.name, c.tagline, c.bio, c.avatar_path, c.google_picture, u.created_at
  from auth.users u
  cross join lateral private.profile_card(u.id) c
  where u.id = (select auth.uid());
$$;

-- get_invitation: the friend's name on a valid link, and the owner's card.
create function public.get_invitation(p_code text)
returns table (name text, owner_name text, owner_tagline text, owner_bio text, owner_avatar_path text, owner_google_picture text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name, c.name, c.tagline, c.bio, c.avatar_path, c.google_picture
  from public.friends f
  cross join lateral private.profile_card(f.owner_id) c
  where f.invite_code = p_code
    and f.invite_expires_at > now();
$$;

-- get_friendships: each owner who invited the signed-in account, with their card.
create function public.get_friendships()
returns table (
  name text, approved boolean,
  owner_name text, owner_tagline text, owner_bio text, owner_avatar_path text, owner_google_picture text
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name, f.approved_at is not null, c.name, c.tagline, c.bio, c.avatar_path, c.google_picture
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
