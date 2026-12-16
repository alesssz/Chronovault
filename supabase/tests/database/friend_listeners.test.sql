-- =============================================================================
-- Friends counted as themselves (pgTAP, …_friend_plays_and_votes.sql): an
-- approved friend of the owner, signed in, plays and votes under their
-- account's id whatever browser id they send, so one friend on two devices is
-- one listener and one vote, the vote under the owner's name for them, and the
-- caps on anonymous writes do not hold them back. A friend waiting for
-- approval, another listener and an anonymous visitor keep the browser's id.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): owner O; listeners L (O's friend, approved),
-- M (O's friend, waiting) and N (nobody's friend). O's unlisted track and
-- unlisted group of versions of two tracks.
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'o@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'l@listen.local'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm@listen.local'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n@listen.local');

update public.profiles set role = 'owner' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

insert into public.tracks (id, user_id, title, audio_path, mime_type, size_bytes, visibility, status) values
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Take 1',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.flac', 'audio/flac', 1, 'unlisted', 'draft'),
  ('a2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Take 2',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a2222222-2222-4222-8222-222222222222.flac', 'audio/flac', 1, 'unlisted', 'draft');
insert into public.playlists (id, user_id, title, visibility, purpose) values
  ('b2222222-2222-4222-8222-222222222222', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Takes', 'unlisted', 'versions');
insert into public.playlist_tracks (playlist_id, track_id, position) values
  ('b2222222-2222-4222-8222-222222222222', 'a1111111-1111-4111-8111-111111111111', 0),
  ('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222', 1);

insert into public.friends (owner_id, name, user_id, account_email, approved_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Lisa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'l@listen.local', now()),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Mia', 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'm@listen.local', null);

-- Take 1 today: 100 visitors already, the most a track takes from anonymous browsers.
insert into public.plays (owner_id, track_id, playlist_id, listener, listener_id)
select 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'a1111111-1111-4111-8111-111111111111', null, 'visitor', gen_random_uuid()
from generate_series(1, 100);

set local role authenticated;

-- The claims of a user, as their session would carry them.
create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- -----------------------------------------------------------------------------
-- Plays
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select lives_ok(
  $$ select public.record_play('a1111111-1111-4111-8111-111111111111', null, '91111111-1111-4111-8111-111111111111', false);
     select public.record_play('a1111111-1111-4111-8111-111111111111', null, '92222222-2222-4222-8222-222222222222', true) $$,
  'the friend plays a track their browsers'' cap would have refused, from two devices'
);

reset role;
select results_eq(
  $$ select listener::text, listener_id, completed from public.plays
     where track_id = 'a1111111-1111-4111-8111-111111111111' and listener <> 'visitor' $$,
  $$ values ('friend', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, true) $$,
  'and counts once, as a friend, under their account, completed by the second device'
);
set local role authenticated;

select pg_temp.sign_in('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select public.record_play('a2222222-2222-4222-8222-222222222222', null, '93333333-3333-4333-8333-333333333333', false);
select pg_temp.sign_in('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
select public.record_play('a2222222-2222-4222-8222-222222222222', null, '94444444-4444-4444-8444-444444444444', false);
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);
select public.record_play('a2222222-2222-4222-8222-222222222222', null, '95555555-5555-4555-8555-555555555555', false);

reset role;
select results_eq(
  $$ select listener::text, listener_id from public.plays where track_id = 'a2222222-2222-4222-8222-222222222222' order by listener_id $$,
  $$ values ('visitor', '93333333-3333-4333-8333-333333333333'::uuid),
            ('visitor', '94444444-4444-4444-8444-444444444444'::uuid),
            ('visitor', '95555555-5555-4555-8555-555555555555'::uuid) $$,
  'a friend waiting for approval, another listener and an anonymous visitor count by their browser'
);
set local role authenticated;

-- -----------------------------------------------------------------------------
-- Votes
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select lives_ok(
  $$ select public.cast_version_vote('b2222222-2222-4222-8222-222222222222', 'a1111111-1111-4111-8111-111111111111',
       '91111111-1111-4111-8111-111111111111', 'Typed name', null);
     select public.cast_version_vote('b2222222-2222-4222-8222-222222222222', 'a2222222-2222-4222-8222-222222222222',
       '92222222-2222-4222-8222-222222222222', null, 'Better chorus') $$,
  'the friend votes from one device, then changes the pick from another'
);

reset role;
select results_eq(
  $$ select voter_id, track_id, name, comment from public.version_votes
     where playlist_id = 'b2222222-2222-4222-8222-222222222222' $$,
  $$ values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'a2222222-2222-4222-8222-222222222222'::uuid, 'Lisa', 'Better chorus') $$,
  'one vote, under their account and the owner''s name for them, whatever was typed'
);
set local role authenticated;

select results_eq(
  $$ select track_id, friend_name from public.get_version_vote('b2222222-2222-4222-8222-222222222222', '96666666-6666-4666-8666-666666666666') $$,
  $$ values ('a2222222-2222-4222-8222-222222222222'::uuid, 'Lisa') $$,
  'a third device sees the friend''s pick and their name'
);

select pg_temp.sign_in('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');
select results_eq(
  $$ select track_id, friend_name from public.get_version_vote('b2222222-2222-4222-8222-222222222222', '91111111-1111-4111-8111-111111111111') $$,
  $$ values (null::uuid, null::text) $$,
  'another listener sends the friend''s browser id: no pick, no name'
);
select lives_ok(
  $$ select public.cast_version_vote('b2222222-2222-4222-8222-222222222222', 'a1111111-1111-4111-8111-111111111111',
       '94444444-4444-4444-8444-444444444444', 'Nina', null) $$,
  'another listener votes by their browser'
);

reset role;
select results_eq(
  $$ select voter_id, name from public.version_votes
     where playlist_id = 'b2222222-2222-4222-8222-222222222222' and voter_id <> 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  $$ values ('94444444-4444-4444-8444-444444444444'::uuid, 'Nina') $$,
  'under their browser''s id, with the name they typed'
);

-- The group full of visitors' votes: 48 more, 50 in all.
insert into public.version_votes (playlist_id, voter_id, track_id)
select 'b2222222-2222-4222-8222-222222222222', gen_random_uuid(), 'a1111111-1111-4111-8111-111111111111'
from generate_series(1, 48);
delete from public.version_votes where voter_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
insert into public.version_votes (playlist_id, voter_id, track_id)
values ('b2222222-2222-4222-8222-222222222222', gen_random_uuid(), 'a1111111-1111-4111-8111-111111111111');
set local role authenticated;

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select lives_ok(
  $$ select public.cast_version_vote('b2222222-2222-4222-8222-222222222222', 'a1111111-1111-4111-8111-111111111111',
       '91111111-1111-4111-8111-111111111111', null, null) $$,
  'a friend still votes on a group full of visitors'' votes'
);

select lives_ok(
  $$ select public.withdraw_version_vote('b2222222-2222-4222-8222-222222222222', '92222222-2222-4222-8222-222222222222') $$,
  'and withdraws from another device'
);
select results_eq(
  $$ select track_id from public.get_version_vote('b2222222-2222-4222-8222-222222222222', '91111111-1111-4111-8111-111111111111') $$,
  $$ values (null::uuid) $$,
  'after which no device of theirs has a pick'
);

select * from finish();
rollback;
