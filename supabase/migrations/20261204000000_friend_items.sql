-- =============================================================================
-- Chronovault — sending tracks and playlists to friends
--
-- A friend kept one link per thing they were sent, and a lost link was a lost
-- song. An owner now sends a track, a playlist or a group of versions to
-- friends who joined (their account approved), and the friend finds it on
-- Shared with me, whatever its visibility: sending a private track is how to
-- share it with one person only.
--
-- - `friend_items`: one row per friend and item (a track or a playlist, a
--   group of versions being a playlist). Deleting the friend, the track or the
--   playlist deletes the row. The owner reads, adds and removes rows of their
--   own friends and items only, and adds them only for a friend whose account
--   they approved; a listener reads none (they go through the functions).
-- - `private.sent_to_me_track` / `sent_to_me_playlist`: the signed-in account
--   is an approved friend the item was sent to. Every function that serves the
--   share pages (`get_shared_*`), the votes of a group, the plays and the
--   signing of covers now accepts "not private, or sent to me": the friend
--   opens the very pages a link opens, and anyone else still finds a private
--   item missing. A friend waiting for approval reaches nothing.
-- - `get_shared_with_me()`: what was sent to the signed-in account, newest
--   first, with the shareable fields only and each owner's card.
-- =============================================================================

create table public.friend_items (
  id          uuid primary key default gen_random_uuid(),
  friend_id   uuid not null references public.friends (id) on delete cascade,
  track_id    uuid references public.tracks (id) on delete cascade,
  playlist_id uuid references public.playlists (id) on delete cascade,
  sent_at     timestamptz not null default now(),
  constraint friend_items_one_item check (num_nonnulls(track_id, playlist_id) = 1),
  -- Sent once: sending again changes nothing (nulls are distinct, so the other kind never clashes).
  constraint friend_items_track_once unique (friend_id, track_id),
  constraint friend_items_playlist_once unique (friend_id, playlist_id)
);

-- The helpers below look items up by what they point to.
create index friend_items_track_idx on public.friend_items (track_id) where track_id is not null;
create index friend_items_playlist_idx on public.friend_items (playlist_id) where playlist_id is not null;

alter table public.friend_items enable row level security;

create policy "friend items: read own friends'"
  on public.friend_items for select
  to authenticated
  using (exists (
    select 1 from public.friends f
    where f.id = friend_items.friend_id and f.owner_id = (select auth.uid())
  ));

create policy "friend items: send own items to own joined friends"
  on public.friend_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.friends f
      where f.id = friend_items.friend_id
        and f.owner_id = (select auth.uid())
        and f.user_id is not null
        and f.approved_at is not null
    )
    and (track_id is null or exists (
      select 1 from public.tracks t where t.id = friend_items.track_id and t.user_id = (select auth.uid())
    ))
    and (playlist_id is null or exists (
      select 1 from public.playlists p where p.id = friend_items.playlist_id and p.user_id = (select auth.uid())
    ))
    and (select private.is_owner())
  );

create policy "friend items: unsend own"
  on public.friend_items for delete
  to authenticated
  using (
    exists (
      select 1 from public.friends f
      where f.id = friend_items.friend_id and f.owner_id = (select auth.uid())
    )
    and (select private.is_owner())
  );

grant select, insert, delete on table public.friend_items to authenticated;

-- -----------------------------------------------------------------------------
-- Sent to the signed-in account, approved. Security definer: a listener reads
-- no `friends` or `friend_items` row. Called by the functions below only.
-- -----------------------------------------------------------------------------
create function private.sent_to_me_track(p_track_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.friend_items i
    join public.friends f on f.id = i.friend_id
    where i.track_id = p_track_id
      and f.user_id = (select auth.uid())
      and f.approved_at is not null
  );
$$;

create function private.sent_to_me_playlist(p_playlist_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.friend_items i
    join public.friends f on f.id = i.friend_id
    where i.playlist_id = p_playlist_id
      and f.user_id = (select auth.uid())
      and f.approved_at is not null
  );
$$;

revoke all on function private.sent_to_me_track(uuid) from public, anon, authenticated;
revoke all on function private.sent_to_me_playlist(uuid) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- The share pages' functions: "not private, or sent to me". Each is the
-- current definition with that one condition widened.
-- -----------------------------------------------------------------------------
create or replace function public.get_shared_track(p_track_id uuid)
returns table (
  id uuid, title text, composers text, album text, year smallint, genre text, description text, lyrics text,
  lyrics_synced jsonb, duration_seconds real, peaks jsonb, cover_path text, audio_path text,
  visibility public.track_visibility, status public.track_status, updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id, t.title, t.composers, t.album, t.year, coalesce(s.name, g.name), t.description,
    t.lyrics, t.lyrics_synced, t.duration_seconds, t.peaks, t.cover_path,
    t.audio_path, t.visibility, t.status, t.updated_at
  from public.tracks t
  left join public.genres g on g.id = t.genre_id
  left join public.subgenres s on s.id = t.subgenre_id
  where t.id = p_track_id
    and (t.visibility <> 'private' or private.sent_to_me_track(t.id));
$$;

create or replace function public.get_shared_playlist(p_playlist_id uuid)
returns table (
  id uuid, title text, description text, cover_path text, visibility public.track_visibility,
  purpose public.playlist_purpose, updated_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.description, p.cover_path, p.visibility, p.purpose, p.updated_at
  from public.playlists p
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id));
$$;

create or replace function public.get_shared_playlist_cover(p_playlist_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    p.cover_path,
    (select t.cover_path
     from public.playlist_tracks pt
     join public.tracks t on t.id = pt.track_id
     where pt.playlist_id = p.id and t.cover_path is not null
     order by pt.position
     limit 1)
  )
  from public.playlists p
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id));
$$;

create or replace function public.get_shared_playlist_track_audio(p_playlist_id uuid, p_track_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select t.audio_path
  from public.playlists p
  join public.playlist_tracks pt on pt.playlist_id = p.id
  join public.tracks t on t.id = pt.track_id
  where p.id = p_playlist_id
    and pt.track_id = p_track_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id));
$$;

create or replace function public.get_shared_playlist_tracks(p_playlist_id uuid)
returns table (
  "position" integer, id uuid, title text, composers text, album text, year smallint, genre text,
  description text, lyrics text, lyrics_synced jsonb, duration_seconds real, peaks jsonb, cover_path text,
  status public.track_status, updated_at timestamptz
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
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
  order by pt.position;
$$;

-- The group a vote is cast on (cast_version_vote, withdraw_version_vote through check_version_voting).
create or replace function public.shared_group_owner(p_playlist_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.user_id
  from public.playlists p
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
    and p.purpose = 'versions';
$$;

create or replace function public.get_version_vote(p_playlist_id uuid, p_voter_id uuid)
returns table (open boolean, is_owner boolean, track_id uuid, name text, comment text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.version_voting_open(p.id),
    coalesce(p.user_id = (select auth.uid()), false),
    v.track_id,
    v.name,
    v.comment
  from public.playlists p
  left join public.version_votes v
    on v.playlist_id = p.id
    and v.voter_id = p_voter_id
    and exists (select 1 from public.playlist_tracks pt where pt.playlist_id = p.id and pt.track_id = v.track_id)
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
    and p.purpose = 'versions';
$$;

-- The covers (and, locally, the audio) a page may sign: through the storage policy.
create or replace function private.is_shared_track_file(p_bucket text, p_path text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tracks t
    where (
        (p_bucket = 'audio' and t.audio_path = p_path)
        or (p_bucket = 'covers' and t.cover_path = p_path)
      )
      and (
        t.visibility <> 'private'
        or private.sent_to_me_track(t.id)
        or exists (
          select 1
          from public.playlist_tracks pt
          join public.playlists p on p.id = pt.playlist_id
          where pt.track_id = t.id
            and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
        )
      )
  )
  or (
    p_bucket = 'covers'
    and exists (
      select 1 from public.playlists p
      where p.cover_path = p_path
        and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
    )
  );
$$;

create or replace function public.record_play(p_track_id uuid, p_playlist_id uuid, p_listener_id uuid, p_completed boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- The signed-in user, or null for an anonymous visitor.
  v_caller   uuid := (select auth.uid());
  -- The playlist the track was really heard through (checked below).
  v_playlist uuid;
  -- The track's owner, found only when the caller may listen to it.
  v_owner    uuid;
  -- Today in UTC, the day a play is counted on (the plays.played_on default).
  v_today    date := (now() at time zone 'utc')::date;
begin
  -- A playlist context must be real: a shared playlist (or one sent to the caller, or the caller's own) that contains the track.
  if p_playlist_id is not null then
    select p.id into v_playlist
    from public.playlists p
    join public.playlist_tracks pt on pt.playlist_id = p.id
    where p.id = p_playlist_id
      and pt.track_id = p_track_id
      and (p.visibility <> 'private' or p.user_id = v_caller or private.sent_to_me_playlist(p.id));
    if v_playlist is null then
      raise exception 'track not found' using errcode = 'P0002';
    end if;
  end if;

  -- The track itself: reachable through that playlist, shared on its own, sent to the caller, or the caller's.
  select t.user_id into v_owner
  from public.tracks t
  where t.id = p_track_id
    and (v_playlist is not null or t.visibility <> 'private' or t.user_id = v_caller or private.sent_to_me_track(t.id));
  if v_owner is null then
    raise exception 'track not found' using errcode = 'P0002';
  end if;

  -- A visitor must say which browser they are (the API always sends it).
  if v_owner is distinct from v_caller and p_listener_id is null then
    raise exception 'listener id required' using errcode = '22P02';
  end if;

  -- The cap: a visitor not yet counted for this track today needs a free place.
  if v_owner is distinct from v_caller then
    -- One visitor's play of this track at a time until commit: parallel
    -- requests cannot all see the same free place.
    perform pg_advisory_xact_lock(hashtextextended('record_play:' || p_track_id::text, 0));
    if not exists (
      select 1 from public.plays p
      where p.track_id = p_track_id and p.played_on = v_today
        and p.listener = 'visitor' and p.listener_id = p_listener_id
    ) and (
      select count(distinct p.listener_id) from public.plays p
      where p.track_id = p_track_id and p.played_on = v_today and p.listener = 'visitor'
    ) >= 100 then
      raise exception 'too many listeners of this track today' using errcode = '53400';
    end if;
  end if;

  insert into public.plays (owner_id, track_id, playlist_id, listener, listener_id, completed)
  values (
    v_owner,
    p_track_id,
    v_playlist,
    case when v_owner = v_caller then 'owner' else 'visitor' end::public.listener_kind,
    case when v_owner = v_caller then v_caller else p_listener_id end,
    coalesce(p_completed, false)
  )
  -- Already counted today: only "completed" can change, and never back to false.
  on conflict on constraint plays_once_a_day
  do update set completed = public.plays.completed or excluded.completed;
end;
$$;

-- -----------------------------------------------------------------------------
-- Shared with me: what was sent to the signed-in account, approved, newest
-- first. The shareable fields only (never the Suno prompt, mastering or the
-- audio path), a playlist's own cover or its first track's, and each owner's
-- card (private.profile_card).
-- -----------------------------------------------------------------------------
create function public.get_shared_with_me()
returns table (
  id uuid, sent_at timestamptz,
  track_id uuid, playlist_id uuid, purpose public.playlist_purpose,
  title text, composers text, duration_seconds real, track_count integer, cover_path text,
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
