-- =============================================================================
-- Sending to friends (pgTAP, …_friend_items.sql): an owner sends their own
-- tracks and playlists to their own joined friends only, once each; the
-- friend reaches them through the share pages' functions whatever their
-- visibility (the track, the playlist's tracks and audio, the covers, a
-- group's vote, the plays), and Shared with me lists them; a friend waiting
-- for approval, another listener and a visitor reach nothing; the friend, and
-- nobody else, may pass on the link of what was sent and is not private;
-- unsending or removing the friend takes it all back.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(32);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): owners O and P; listeners L (O's friend,
-- approved, and P's), M (O's friend, waiting) and N (nobody's friend).
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'o@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'l@listen.local'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm@listen.local'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n@listen.local');

update public.profiles set role = 'owner'
where user_id in (select id from auth.users where email like '%@test.local');

-- O's private track (with a cover), private playlist and private group of versions holding it; O's
-- unlisted track, in the private playlist too, and an unlisted playlist of it and a private one; P's track.
insert into public.tracks (id, user_id, title, audio_path, cover_path, mime_type, size_bytes, visibility, status, suno_prompt) values
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Secret song',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.flac',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp', 'audio/flac', 1, 'private', 'draft', 'never shared'),
  ('a2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Secret song, take 2',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a2222222-2222-4222-8222-222222222222.flac', null, 'audio/flac', 1, 'private', 'draft', null),
  ('a3333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Open song',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a3333333-3333-4333-8333-333333333333.flac', null, 'audio/flac', 1, 'unlisted', 'draft', null),
  ('c1111111-1111-4111-8111-111111111111', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'P''s song',
   'cccccccc-cccc-4ccc-8ccc-cccccccccccc/c1111111-1111-4111-8111-111111111111.flac', null, 'audio/flac', 1, 'private', 'draft', null);

insert into public.playlists (id, user_id, title, visibility, purpose) values
  ('b1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Secret list', 'private', 'playlist'),
  ('b2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Secret song', 'private', 'versions'),
  ('b3333333-3333-4333-8333-333333333333', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Open list', 'unlisted', 'playlist');
insert into public.playlist_tracks (playlist_id, track_id, position) values
  ('b1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 0),
  ('b2222222-2222-4222-8222-222222222222', 'a1111111-1111-4111-8111-111111111111', 0),
  ('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 1),
  ('b1111111-1111-4111-8111-111111111111', 'a3333333-3333-4333-8333-333333333333', 1),
  ('b3333333-3333-4333-8333-333333333333', 'a3333333-3333-4333-8333-333333333333', 0),
  ('b3333333-3333-4333-8333-333333333333', 'a2222222-2222-4222-8222-222222222222', 1);

insert into public.friends (id, owner_id, name, user_id, account_email, approved_at) values
  ('f1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Lisa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'l@listen.local', now()),
  ('f2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Mia', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'm@listen.local', null),
  ('f3333333-3333-4333-8333-333333333333', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Lisa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'l@listen.local', now());

set local role authenticated;

-- The claims of a user, as their session would carry them.
create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- -----------------------------------------------------------------------------
-- The owner sends
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select lives_ok(
  $$ insert into public.friend_items (friend_id, track_id) values ('f1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111') $$,
  'an owner sends their private track to a joined friend'
);
select lives_ok(
  $$ insert into public.friend_items (friend_id, playlist_id) values
       ('f1111111-1111-4111-8111-111111111111', 'b1111111-1111-4111-8111-111111111111'),
       ('f1111111-1111-4111-8111-111111111111', 'b2222222-2222-4222-8222-222222222222') $$,
  'and their private playlist and group of versions'
);
select throws_ok(
  $$ insert into public.friend_items (friend_id, track_id) values ('f1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111') $$,
  '23505', null, 'an item is sent to a friend once'
);
select throws_ok(
  $$ insert into public.friend_items (friend_id, track_id, playlist_id) values
       ('f1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222', 'b1111111-1111-4111-8111-111111111111') $$,
  '23514', null, 'a row is a track or a playlist, never both'
);
select throws_ok(
  $$ insert into public.friend_items (friend_id, track_id) values ('f1111111-1111-4111-8111-111111111111', 'c1111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'never another owner''s track'
);
select throws_ok(
  $$ insert into public.friend_items (friend_id, track_id) values ('f3333333-3333-4333-8333-333333333333', 'a2222222-2222-4222-8222-222222222222') $$,
  '42501', null, 'never to another owner''s friend'
);
select throws_ok(
  $$ insert into public.friend_items (friend_id, track_id) values ('f2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222') $$,
  '42501', null, 'never to a friend still waiting for approval'
);
select is((select count(*)::integer from public.friend_items), 3, 'the owner reads what they sent');

-- -----------------------------------------------------------------------------
-- The friend reaches it, through the share pages' functions
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select is_empty($$ select 1 from public.friend_items $$, 'a friend reads no row of the table');
select throws_ok(
  $$ insert into public.friend_items (friend_id, track_id) values ('f1111111-1111-4111-8111-111111111111', 'a2222222-2222-4222-8222-222222222222') $$,
  '42501', null, 'and sends nothing'
);
select set_eq(
  $$ select title from public.get_shared_with_me() $$,
  $$ values ('Secret song'), ('Secret list'), ('Secret song') $$,
  'Shared with me lists the track, the playlist and the group'
);
select results_eq(
  $$ select owner_name, cover_path from public.get_shared_with_me() where track_id is not null $$,
  $$ values ('o', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp') $$,
  'each with its owner''s card and the cover to sign'
);
select results_eq(
  $$ select title from public.get_shared_track('a1111111-1111-4111-8111-111111111111') $$,
  $$ values ('Secret song') $$,
  'the private track sent opens on its share page'
);
select is_empty(
  $$ select 1 from public.get_shared_track('a2222222-2222-4222-8222-222222222222') $$,
  'a private track not sent does not, on its own'
);
select results_eq(
  $$ select title from public.get_shared_playlist_tracks('b2222222-2222-4222-8222-222222222222') $$,
  $$ values ('Secret song'), ('Secret song, take 2') $$,
  'the group sent opens with its versions'
);
select isnt(
  public.get_shared_playlist_track_audio('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222'),
  null,
  'and each version''s audio is reached through it'
);
select ok(
  private.is_shared_track_file('covers', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp'),
  'the friend may sign the cover of what was sent'
);
select lives_ok(
  $$ select public.cast_version_vote('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222',
       '99999999-9999-4999-8999-999999999999', 'Lisa', null) $$,
  'the friend votes on the private group sent'
);
select lives_ok(
  $$ select public.record_play('a1111111-1111-4111-8111-111111111111', null, '99999999-9999-4999-8999-999999999999', false) $$,
  'and their play of the private track counts'
);

-- -----------------------------------------------------------------------------
-- Nobody else
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select is_empty(
  $$ select 1 from public.get_shared_track('a1111111-1111-4111-8111-111111111111')
     union all select 1 from public.get_shared_with_me() $$,
  'a friend waiting for approval reaches nothing'
);

select pg_temp.sign_in('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
select ok(
  not private.is_shared_track_file('covers', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp')
  and not exists (select 1 from public.get_shared_playlist('b1111111-1111-4111-8111-111111111111')),
  'another listener reaches neither the cover nor the playlist'
);

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select is_empty(
  $$ select 1 from public.get_shared_track('a1111111-1111-4111-8111-111111111111') $$,
  'a visitor finds the private track missing, as before'
);

-- -----------------------------------------------------------------------------
-- The links a friend may pass on: what was sent to them and is not private
-- -----------------------------------------------------------------------------
set local role authenticated;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into public.friend_items (friend_id, track_id) values ('f1111111-1111-4111-8111-111111111111', 'a3333333-3333-4333-8333-333333333333');
insert into public.friend_items (friend_id, playlist_id) values ('f1111111-1111-4111-8111-111111111111', 'b3333333-3333-4333-8333-333333333333');

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select results_eq(
  $$ select can_share from public.get_shared_track('a3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_track('a1111111-1111-4111-8111-111111111111') $$,
  $$ values (true), (false) $$,
  'the friend may share an unlisted track sent to them, not a private one'
);
select results_eq(
  $$ select can_share from public.get_shared_playlist('b3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist('b1111111-1111-4111-8111-111111111111') $$,
  $$ values (true), (false) $$,
  'the same for playlists'
);
select results_eq(
  $$ select title, can_share from public.get_shared_playlist_tracks('b3333333-3333-4333-8333-333333333333')
     union all select title, can_share from public.get_shared_playlist_tracks('b1111111-1111-4111-8111-111111111111') $$,
  $$ values ('Open song', true), ('Secret song, take 2', false), ('Secret song', false), ('Open song', true) $$,
  'of a playlist sent, private or not, they may share the tracks that are not private themselves'
);
select set_eq(
  $$ select title, can_share from public.get_shared_with_me() where purpose is distinct from 'versions' $$,
  $$ values ('Open song', true), ('Open list', true), ('Secret song', false), ('Secret list', false) $$,
  'and Shared with me says the same'
);

select pg_temp.sign_in('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
select results_eq(
  $$ select can_share from public.get_shared_track('a3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist('b3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist_tracks('b3333333-3333-4333-8333-333333333333') $$,
  $$ values (false), (false), (false), (false) $$,
  'a listener with the links alone is told nothing: not which of the playlist''s tracks are private'
);

select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select results_eq(
  $$ select can_share from public.get_shared_track('a3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist('b3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist_tracks('b3333333-3333-4333-8333-333333333333') $$,
  $$ values (false), (false), (false), (false) $$,
  'nor is the owner, who shares from their own pages'
);

set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select results_eq(
  $$ select can_share from public.get_shared_track('a3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist('b3333333-3333-4333-8333-333333333333')
     union all select can_share from public.get_shared_playlist_tracks('b3333333-3333-4333-8333-333333333333') $$,
  $$ values (false), (false), (false), (false) $$,
  'nor a visitor'
);

-- -----------------------------------------------------------------------------
-- Taken back
-- -----------------------------------------------------------------------------
set local role authenticated;
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
delete from public.friend_items where playlist_id = 'b1111111-1111-4111-8111-111111111111';

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select is_empty(
  $$ select 1 from public.get_shared_playlist('b1111111-1111-4111-8111-111111111111') $$,
  'unsent, the playlist is missing for the friend again'
);

select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
delete from public.friends where id = 'f1111111-1111-4111-8111-111111111111';

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select is_empty($$ select 1 from public.get_shared_with_me() $$, 'a friend removed keeps nothing of what they were sent');
select results_eq(
  $$ select can_share from public.get_shared_track('a3333333-3333-4333-8333-333333333333') $$,
  $$ values (false) $$,
  'an unlisted track still opens by its link, as for anyone, with nothing to share it by'
);

select * from finish();
rollback;
