-- =============================================================================
-- Chronovault — a friend may pass on the link of what was sent to them
--
-- An unlisted or public item's link works for anyone, but a friend it was sent
-- to could only copy it from the address bar, which the installed app does not
-- show. The share pages and Shared with me now get a share button, and need to
-- know where it belongs: `can_share`, true when the item is not private (a
-- private one's link opens for nobody else) and was sent to the signed-in
-- account. A playlist's tracks follow the playlist that was sent, each one not
-- private itself: that track's own link is the one passed on.
--
-- It is a yes or no for the friend alone, not the visibility: for a visitor
-- with a playlist's link it is always false, so they still cannot tell which
-- of its tracks are private.
--
-- Each function is the one of …_friend_items.sql with that column added. A
-- function's result type cannot change in place, hence drop + create, and the
-- grants again (new functions grant nothing by default, …_default_privileges.sql).
-- =============================================================================

drop function public.get_shared_track(uuid);

create function public.get_shared_track(p_track_id uuid)
returns table (
  id uuid, title text, composers text, album text, year smallint, genre text, description text, lyrics text,
  lyrics_synced jsonb, duration_seconds real, peaks jsonb, cover_path text, audio_path text,
  visibility public.track_visibility, status public.track_status, updated_at timestamptz, can_share boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id, t.title, t.composers, t.album, t.year, coalesce(s.name, g.name), t.description,
    t.lyrics, t.lyrics_synced, t.duration_seconds, t.peaks, t.cover_path,
    t.audio_path, t.visibility, t.status, t.updated_at,
    t.visibility <> 'private' and private.sent_to_me_track(t.id)
  from public.tracks t
  left join public.genres g on g.id = t.genre_id
  left join public.subgenres s on s.id = t.subgenre_id
  where t.id = p_track_id
    and (t.visibility <> 'private' or private.sent_to_me_track(t.id));
$$;

revoke all on function public.get_shared_track(uuid) from public;
grant execute on function public.get_shared_track(uuid) to anon, authenticated;

drop function public.get_shared_playlist(uuid);

create function public.get_shared_playlist(p_playlist_id uuid)
returns table (
  id uuid, title text, description text, cover_path text, visibility public.track_visibility,
  purpose public.playlist_purpose, updated_at timestamptz, can_share boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id, p.title, p.description, p.cover_path, p.visibility, p.purpose, p.updated_at,
    p.visibility <> 'private' and private.sent_to_me_playlist(p.id)
  from public.playlists p
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id));
$$;

revoke all on function public.get_shared_playlist(uuid) from public;
grant execute on function public.get_shared_playlist(uuid) to anon, authenticated;

drop function public.get_shared_playlist_tracks(uuid);

create function public.get_shared_playlist_tracks(p_playlist_id uuid)
returns table (
  "position" integer, id uuid, title text, composers text, album text, year smallint, genre text,
  description text, lyrics text, lyrics_synced jsonb, duration_seconds real, peaks jsonb, cover_path text,
  status public.track_status, updated_at timestamptz, can_share boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pt.position, t.id, t.title, t.composers, t.album, t.year, g.name, t.description,
    t.lyrics, t.lyrics_synced, t.duration_seconds, t.peaks, t.cover_path,
    t.status, t.updated_at,
    t.visibility <> 'private' and private.sent_to_me_playlist(p.id)
  from public.playlists p
  join public.playlist_tracks pt on pt.playlist_id = p.id
  join public.tracks t on t.id = pt.track_id
  left join public.genres g on g.id = t.genre_id
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
  order by pt.position;
$$;

revoke all on function public.get_shared_playlist_tracks(uuid) from public;
grant execute on function public.get_shared_playlist_tracks(uuid) to anon, authenticated;

drop function public.get_shared_with_me();

create function public.get_shared_with_me()
returns table (
  id uuid, sent_at timestamptz,
  track_id uuid, playlist_id uuid, purpose public.playlist_purpose,
  title text, composers text, duration_seconds real, track_count integer, cover_path text, can_share boolean,
  owner_name text, owner_tagline text, owner_bio text, owner_avatar_path text, owner_google_picture text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    i.id, i.sent_at,
    t.id, p.id, p.purpose,
    coalesce(t.title, p.title), t.composers, t.duration_seconds,
    case when p.id is null then null else (select count(*)::integer from public.playlist_tracks pt where pt.playlist_id = p.id) end,
    coalesce(t.cover_path, p.cover_path, (
      select tt.cover_path
      from public.playlist_tracks pt
      join public.tracks tt on tt.id = pt.track_id
      where pt.playlist_id = p.id and tt.cover_path is not null
      order by pt.position
      limit 1
    )),
    coalesce(t.visibility, p.visibility) <> 'private',
    c.name, c.tagline, c.bio, c.avatar_path, c.google_picture
  from public.friend_items i
  join public.friends f on f.id = i.friend_id
  left join public.tracks t on t.id = i.track_id
  left join public.playlists p on p.id = i.playlist_id
  cross join lateral private.profile_card(f.owner_id) c
  where f.user_id = (select auth.uid())
    and f.approved_at is not null
  order by i.sent_at desc, i.id;
$$;

revoke all on function public.get_shared_with_me() from public, anon, authenticated;
grant execute on function public.get_shared_with_me() to authenticated;
