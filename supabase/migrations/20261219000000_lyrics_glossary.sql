-- =============================================================================
-- Chronovault — a glossary of a track's lyrics
--
-- Lyrics of historical tracks carry words and phrases in Latin, Proto-Germanic,
-- Ancient Greek…: the glossary gives each one its translation, its language and
-- a note. It is kept apart from the lyrics, which stay as they are (their LRC
-- import and export, the sync editor); the app finds each entry in the lyrics
-- by itself, every repetition of a chorus included.
--
-- `lyrics_glossary`: an array, empty for none, of
--   { term ≤ 200, language ≤ 60 or null, translation ≤ 500, note ≤ 1000 or null }
-- at most 100 entries, every key there and no other: the API's own limits
-- (shared/schemas/track.ts), the database checks the shape the API writes, as
-- for the synced lyrics (…_storage_writes_and_track_limits.sql).
--
-- Visitors and friends see it with the lyrics: the two share functions return
-- it. Their result type changes, hence drop + create (those of
-- …_friend_share_links.sql, the playlist's with its subgenre of
-- …_shared_playlist_subgenres.sql) and the grants again.
-- =============================================================================

alter table public.tracks
  add column lyrics_glossary jsonb not null default '[]'::jsonb,
  add constraint tracks_lyrics_glossary_shape check (
    case when jsonb_typeof(lyrics_glossary) = 'array' then
      jsonb_array_length(lyrics_glossary) <= 100
      and not jsonb_path_exists(lyrics_glossary, 'strict $[*] ? (
        @.type() != "object"
        || @.term.type() != "string" || @.term like_regex "^(.{100}){2}." flag "s"
        || @.translation.type() != "string" || @.translation like_regex "^(.{250}){2}." flag "s"
        || (@.language.type() != "string" && @.language.type() != "null")
        || (@.language.type() == "string" && @.language like_regex "^.{61}" flag "s")
        || (@.note.type() != "string" && @.note.type() != "null")
        || (@.note.type() == "string" && @.note like_regex "^(.{250}){4}." flag "s")
        || exists(@.keyvalue() ? (@.key != "term" && @.key != "language" && @.key != "translation" && @.key != "note"))
      )')
      and not jsonb_path_exists(lyrics_glossary,
        'lax $[*] ? (!exists(@.term) || !exists(@.language) || !exists(@.translation) || !exists(@.note))')
    else false end
  );

drop function public.get_shared_track(uuid);

create function public.get_shared_track(p_track_id uuid)
returns table (
  id uuid, title text, composers text, album text, year smallint, genre text, description text, lyrics text,
  lyrics_synced jsonb, lyrics_glossary jsonb, duration_seconds real, peaks jsonb, cover_path text, audio_path text,
  visibility public.track_visibility, status public.track_status, updated_at timestamptz, can_share boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id, t.title, t.composers, t.album, t.year, coalesce(s.name, g.name), t.description,
    t.lyrics, t.lyrics_synced, t.lyrics_glossary, t.duration_seconds, t.peaks, t.cover_path,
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

drop function public.get_shared_playlist_tracks(uuid);

create function public.get_shared_playlist_tracks(p_playlist_id uuid)
returns table (
  "position" integer, id uuid, title text, composers text, album text, year smallint, genre text,
  description text, lyrics text, lyrics_synced jsonb, lyrics_glossary jsonb, duration_seconds real, peaks jsonb,
  cover_path text, status public.track_status, updated_at timestamptz, can_share boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    pt.position, t.id, t.title, t.composers, t.album, t.year, coalesce(s.name, g.name), t.description,
    t.lyrics, t.lyrics_synced, t.lyrics_glossary, t.duration_seconds, t.peaks, t.cover_path,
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

revoke all on function public.get_shared_playlist_tracks(uuid) from public;
grant execute on function public.get_shared_playlist_tracks(uuid) to anon, authenticated;
