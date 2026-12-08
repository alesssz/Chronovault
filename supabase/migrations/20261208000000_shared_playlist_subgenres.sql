-- =============================================================================
-- Chronovault — a shared playlist's tracks name their subgenre again
--
-- A shared track's genre is its most specific name: the subgenre's when set,
-- else the genre's (…_subgenres.sql). get_shared_playlist_tracks() lost that in
-- …_shared_playlist_tracks_no_downloads.sql, rebuilt from a definition older
-- than subgenres, so the same track read "Techno" on its own page and
-- "Electronic" through a playlist.
--
-- The function of …_friend_share_links.sql with the subgenre joined back. Its
-- result type stays the same, so it is replaced in place and keeps its grants.
-- =============================================================================

create or replace function public.get_shared_playlist_tracks(p_playlist_id uuid)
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
    pt.position, t.id, t.title, t.composers, t.album, t.year, coalesce(s.name, g.name), t.description,
    t.lyrics, t.lyrics_synced, t.duration_seconds, t.peaks, t.cover_path,
    t.status, t.updated_at,
    t.visibility <> 'private' and private.sent_to_me_playlist(p.id)
  from public.playlists p
  join public.playlist_tracks pt on pt.playlist_id = p.id
  join public.tracks t on t.id = pt.track_id
  left join public.genres g on g.id = t.genre_id
  left join public.subgenres s on s.id = t.subgenre_id
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
  order by pt.position;
$$;
