-- =============================================================================
-- Chronovault — a shared playlist's tracks without what downloads needed
--
-- The share pages no longer offer downloads: only the owner, signed in,
-- downloads files. get_shared_playlist_tracks() returned two columns for
-- them alone: each track's visibility (public tracks were never offered)
-- and its storage path (for the file's extension). Neither leaves the
-- database any more. A track's audio is still signed through the playlist
-- by get_shared_playlist_track_audio(), which reads the path itself.
--
-- Same function as in …_shared_track_downloads.sql without `visibility` and
-- `audio_path`. A function's result type cannot change in place, hence drop
-- + create, and the grants again (new functions grant nothing by default,
-- …_default_privileges.sql).
-- =============================================================================

drop function public.get_shared_playlist_tracks(uuid);

create function public.get_shared_playlist_tracks(p_playlist_id uuid)
returns table (
  "position"       integer,
  id               uuid,
  title            text,
  composers        text,
  album            text,
  year             smallint,
  genre            text,
  description      text,
  lyrics           text,
  lyrics_synced    jsonb,
  duration_seconds real,
  peaks            jsonb,
  cover_path       text,
  status           public.track_status,
  updated_at       timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pt.position, t.id, t.title, t.composers, t.album, t.year, g.name, t.description,
    t.lyrics, t.lyrics_synced, t.duration_seconds, t.peaks, t.cover_path,
    t.status, t.updated_at
  from public.playlists p
  join public.playlist_tracks pt on pt.playlist_id = p.id
  join public.tracks t on t.id = pt.track_id
  left join public.genres g on g.id = t.genre_id
  where p.id = p_playlist_id
    and p.visibility <> 'private'
  order by pt.position;
$$;

revoke all on function public.get_shared_playlist_tracks(uuid) from public;
grant execute on function public.get_shared_playlist_tracks(uuid) to anon, authenticated;
