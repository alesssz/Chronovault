-- =============================================================================
-- Friends counted as themselves. A play or a vote came with the browser's
-- random id only, so a friend counted once per device and typed their name to
-- vote. A signed-in caller who is an approved friend of the owner is now
-- known: their plays are the `friend` kind under their account's id, the same
-- on every device; their vote is kept under that id too, with the name the
-- owner gave them (the vote panel shows it instead of asking). Anyone else
-- keeps the browser's id, as before. A friend is never held by the caps on
-- anonymous writes: they are bounded by the owner's friends.
--
-- - private.friend_of(owner): the caller's account and the owner's name for
--   them, when the caller is that owner's approved friend; no row otherwise.
-- - record_play, cast_version_vote, withdraw_version_vote: the friend's id in
--   place of the browser's (and their name on a vote).
-- - get_version_vote: the friend's own pick, and their name (`friend_name`)
--   so the panel need not ask; recreated, its columns change.
-- =============================================================================

create function private.friend_of(p_owner uuid)
returns table (user_id uuid, name text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.user_id, f.name
  from public.friends f
  where f.owner_id = p_owner
    and f.user_id = (select auth.uid())
    and f.approved_at is not null;
$$;

-- Internal: only the functions below call it (as their owner).
revoke all on function private.friend_of(uuid) from public, anon, authenticated;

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
  -- The caller's account when they are the owner's approved friend; null otherwise.
  v_friend   uuid;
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

  if v_owner is distinct from v_caller then
    select f.user_id into v_friend from private.friend_of(v_owner) f;
  end if;

  -- A visitor must say which browser they are (the API always sends it).
  if v_owner is distinct from v_caller and v_friend is null and p_listener_id is null then
    raise exception 'listener id required' using errcode = '22P02';
  end if;

  -- The cap: a visitor not yet counted for this track today needs a free place.
  if v_owner is distinct from v_caller and v_friend is null then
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
    case
      when v_owner = v_caller then 'owner'
      when v_friend is not null then 'friend'
      else 'visitor'
    end::public.listener_kind,
    coalesce(case when v_owner = v_caller then v_caller end, v_friend, p_listener_id),
    coalesce(p_completed, false)
  )
  -- Already counted today: only "completed" can change, and never back to false.
  on conflict on constraint plays_once_a_day
  do update set completed = public.plays.completed or excluded.completed;
end;
$$;

create or replace function public.cast_version_vote(
  p_playlist_id uuid,
  p_track_id    uuid,
  p_voter_id    uuid,
  p_name        text,
  p_comment     text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Whose vote: the browser's, or a friend's account.
  v_voter uuid := p_voter_id;
  -- The name shown to the owner: as typed, or the owner's own name for their friend.
  v_name  text := p_name;
  v_friend      uuid;
  v_friend_name text;
begin
  perform public.check_version_voting(p_playlist_id, p_voter_id);

  if not exists (
    select 1 from public.playlist_tracks pt
    where pt.playlist_id = p_playlist_id and pt.track_id = p_track_id
  ) then
    raise exception 'version not found' using errcode = 'P0002';
  end if;

  select f.user_id, f.name into v_friend, v_friend_name
  from private.friend_of(public.shared_group_owner(p_playlist_id)) f;
  if v_friend is not null then
    v_voter := v_friend;
    v_name := v_friend_name;
  end if;

  -- The cap: a new voter needs a free place (one already in only changes their pick). A friend
  -- votes once per group whatever their device, so it bounds visitors' browsers only.
  -- One vote of this group at a time until commit, as for plays.
  perform pg_advisory_xact_lock(hashtextextended('cast_version_vote:' || p_playlist_id::text, 0));
  if v_friend is null and not exists (
    select 1 from public.version_votes v
    where v.playlist_id = p_playlist_id and v.voter_id = v_voter
  ) and (
    select count(*) from public.version_votes v where v.playlist_id = p_playlist_id
  ) >= 50 then
    raise exception 'too many votes in this group' using errcode = '53400';
  end if;

  insert into public.version_votes (playlist_id, voter_id, track_id, name, comment)
  values (p_playlist_id, v_voter, p_track_id, v_name, p_comment)
  on conflict (playlist_id, voter_id)
  do update set track_id = excluded.track_id, name = excluded.name, comment = excluded.comment;
end;
$$;

create or replace function public.withdraw_version_vote(p_playlist_id uuid, p_voter_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.check_version_voting(p_playlist_id, p_voter_id);
  delete from public.version_votes v
  where v.playlist_id = p_playlist_id
    and v.voter_id = coalesce(
      (select f.user_id from private.friend_of(public.shared_group_owner(p_playlist_id)) f),
      p_voter_id
    );
end;
$$;

drop function public.get_version_vote(uuid, uuid);

create function public.get_version_vote(p_playlist_id uuid, p_voter_id uuid)
returns table (open boolean, is_owner boolean, track_id uuid, name text, comment text, friend_name text)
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
    v.comment,
    f.name
  from public.playlists p
  left join lateral private.friend_of(p.user_id) f on true
  left join public.version_votes v
    on v.playlist_id = p.id
    and v.voter_id = coalesce(f.user_id, p_voter_id)
    and exists (select 1 from public.playlist_tracks pt where pt.playlist_id = p.id and pt.track_id = v.track_id)
  where p.id = p_playlist_id
    and (p.visibility <> 'private' or private.sent_to_me_playlist(p.id))
    and p.purpose = 'versions';
$$;

grant execute on function public.get_version_vote(uuid, uuid) to anon, authenticated;
