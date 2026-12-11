-- =============================================================================
-- Owners and listeners (pgTAP, …_listener_role.sql): a new user is a listener,
-- cannot make themselves an owner, and writes nothing, not even rows that
-- are theirs, through the Data API with their own session; every write
-- policy, including one added later, asks for the owner role; the Before
-- User Created hook lets in new Google accounts only.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(22);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): owner O, listener L. L also holds a track
-- and a group of versions, as an owner made a listener would: having rows of
-- one's own is not enough to write.
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'listener@listen.local');

select results_eq(
  $$ select role::text from public.profiles
     where user_id in ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
     order by user_id $$,
  $$ values ('listener'), ('listener') $$,
  'every new user gets a profile, as a listener'
);

update public.profiles set role = 'owner' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

insert into public.tracks (id, user_id, title, audio_path, mime_type, size_bytes) values
  ('b1111111-1111-4111-8111-111111111111', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Kept',
   'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/b1111111-1111-4111-8111-111111111111.flac', 'audio/flac', 1);
insert into public.playlists (id, user_id, title, purpose) values
  ('b2222222-2222-4222-8222-222222222222', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Versions', 'versions');

-- Editable by every user through updateUser: it must not make anyone an owner.
update auth.users set raw_user_meta_data = '{"role": "owner"}'
where id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

-- -----------------------------------------------------------------------------
-- Every write policy asks for the owner role
-- -----------------------------------------------------------------------------
select is_empty(
  $$ select schemaname || '.' || tablename || ': ' || policyname
     from pg_policies
     where (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects'))
       and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
       and (   (qual is not null and qual not like '%private.is_owner()%')
            or (with_check is not null and with_check not like '%private.is_owner()%')) $$,
  'every insert, update and delete policy of the API schema and of Storage asks for the owner role'
);

select isnt_empty(
  $$ select 1 from pg_policies
     where (schemaname = 'public' or (schemaname = 'storage' and tablename = 'objects'))
       and cmd in ('INSERT', 'UPDATE', 'DELETE') $$,
  'there are write policies to check (the check above is not empty by accident)'
);

-- -----------------------------------------------------------------------------
-- The listener
-- -----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", "role": "authenticated", "user_metadata": {"role": "owner"}}', true);

select results_eq(
  $$ select user_id::text, role::text from public.profiles $$,
  $$ values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'listener') $$,
  'a listener reads their own profile, and nobody else''s'
);

select is(private.is_owner(), false, 'a role written in user_metadata, in the token too, makes nobody an owner');

select throws_ok(
  $$ update public.profiles set role = 'owner' $$,
  '42501', null,
  'a listener cannot make themselves an owner'
);

select throws_ok(
  $$ insert into public.profiles (user_id, role) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'owner') $$,
  '42501', null,
  'a listener cannot write a profile'
);

select throws_ok(
  $$ delete from public.profiles $$,
  '42501', null,
  'a listener cannot delete their profile'
);

select throws_ok(
  $$ insert into public.tracks (id, user_id, title, audio_path, mime_type, size_bytes) values
       ('b3333333-3333-4333-8333-333333333333', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'New',
        'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/b3333333-3333-4333-8333-333333333333.flac', 'audio/flac', 1) $$,
  '42501', null,
  'a listener cannot add a track'
);

select is_empty(
  $$ update public.tracks set title = 'Changed' where id = 'b1111111-1111-4111-8111-111111111111' returning 1 $$,
  'a listener cannot change a track, even one of theirs'
);

select is_empty(
  $$ delete from public.tracks where id = 'b1111111-1111-4111-8111-111111111111' returning 1 $$,
  'a listener cannot delete a track, even one of theirs'
);

select throws_ok(
  $$ insert into public.playlists (user_id, title) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'New') $$,
  '42501', null,
  'a listener cannot make a playlist'
);

select is_empty(
  $$ update public.playlists set title = 'Changed' where id = 'b2222222-2222-4222-8222-222222222222' returning 1 $$,
  'a listener cannot change a playlist, even one of theirs'
);

select throws_ok(
  $$ insert into public.playlist_tracks (playlist_id, track_id, position) values
       ('b2222222-2222-4222-8222-222222222222', 'b1111111-1111-4111-8111-111111111111', 0) $$,
  '42501', null,
  'a listener cannot fill a playlist, even one of theirs with a track of theirs'
);

-- The function locks the tracks first (`for key share`), which takes the tracks' update
-- policy: a listener's own track is then "not found" (404), before any row is written.
select throws_ok(
  $$ select public.set_playlist_tracks('b2222222-2222-4222-8222-222222222222',
       array['b1111111-1111-4111-8111-111111111111']::uuid[]) $$,
  'P0002', 'track not found',
  'nor through set_playlist_tracks'
);

select throws_ok(
  $$ insert into public.subgenres (genre_id, user_id, name)
     values ((select id from public.genres order by name limit 1), 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Listener''s own') $$,
  '42501', null,
  'a listener cannot add a subgenre'
);

select throws_ok(
  $$ insert into public.feedback_seen (playlist_id) values ('b2222222-2222-4222-8222-222222222222') $$,
  '42501', null,
  'a listener cannot mark feedback as seen, even on a group of theirs'
);

select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('covers', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/b1111111-1111-4111-8111-111111111111.webp') $$,
  '42501', null,
  'a listener cannot upload a cover, even into their own folder'
);

-- -----------------------------------------------------------------------------
-- The owner, for contrast: the same writes go through
-- -----------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "role": "authenticated"}', true);

select lives_ok(
  $$ insert into public.playlists (user_id, title) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'New') $$,
  'an owner makes a playlist'
);

reset role;

-- -----------------------------------------------------------------------------
-- The Before User Created hook
-- -----------------------------------------------------------------------------
select is(
  public.hook_before_user_created('{"user": {"email": "x@example.com", "app_metadata": {"provider": "google"}}}'),
  '{}'::jsonb,
  'the hook lets in a new Google account'
);

select is(
  public.hook_before_user_created('{"user": {"email": "x@example.com", "app_metadata": {"provider": "email"}}}'),
  '{"error": {"http_code": 403, "message": "This invitation no longer works: ask for a new link."}}'::jsonb,
  'the hook refuses a new account made with a password or an emailed link and no invitation (sign_up_hook.test.sql: with one)'
);

select ok(
  has_function_privilege('supabase_auth_admin', 'public.hook_before_user_created(jsonb)', 'execute'),
  'Supabase Auth may call the hook (the API roles may not: function_privileges.test.sql)'
);

select * from finish();
rollback;
