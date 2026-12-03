-- =============================================================================
-- Names, taglines, bios and pictures (pgTAP, …_profile_name_picture.sql,
-- …_profile_tagline_bio.sql): an owner changes their own name, tagline, bio
-- and picture only, never their role or another's profile, and
-- a listener changes nothing; the name falls back on Google's, then on the
-- email; Google's picture comes from what Google sent, not from metadata the
-- user can edit; pictures go to the owner's own folder of the public
-- `avatars` bucket; a friend reads the owner's name, tagline, bio and picture
-- with the invitation and the friendship.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(28);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): owners A (password) and G (Google), listener L
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'anna.rossi@test.local', '{}', now()),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'g@test.local',
   '{"full_name": "Edited Name", "picture": "https://evil.example/p.png"}', now()),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'l@listen.local', '{}', now());

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) values
  ('google-g', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
   '{"sub": "google-g", "full_name": "Giulia Verdi", "picture": "https://lh3.googleusercontent.com/a/giulia"}',
   'google', now(), now(), now());

-- Owners of their libraries: a new user starts as a listener (…_listener_role.sql).
update public.profiles set role = 'owner'
where user_id in (select id from auth.users where email like '%@test.local');

select is(
  (select row(public, file_size_limit, allowed_mime_types)::text from storage.buckets where id = 'avatars'),
  row(true, 3145728::bigint, array['image/webp'])::text,
  'the avatars bucket is public, and takes WebP of up to 3 MB'
);

set local role authenticated;

-- The claims of a user, as their session would carry them.
create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- -----------------------------------------------------------------------------
-- The name and picture shown
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select results_eq(
  $$ select name, avatar_path, google_picture from public.get_profile() $$,
  $$ values ('anna.rossi', null::text, null::text) $$,
  'without a name or Google, the name is the email before the @, and there is no picture'
);

select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select results_eq(
  $$ select name, google_picture from public.get_profile() $$,
  $$ values ('Giulia Verdi', 'https://lh3.googleusercontent.com/a/giulia') $$,
  'a Google account starts with what Google sent, not with the metadata the user can edit'
);

-- -----------------------------------------------------------------------------
-- An owner changes their own name and picture
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select lives_ok(
  $$ update public.profiles set display_name = 'Anna', avatar_path = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp'
     where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  'an owner sets their name and a picture in their own folder'
);
select results_eq(
  $$ select name, avatar_path from public.get_profile() $$,
  $$ values ('Anna', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp') $$,
  'their profile shows them'
);
select throws_ok(
  $$ update public.profiles set display_name = ' Anna ' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a name is stored trimmed'
);
select throws_ok(
  $$ update public.profiles set display_name = '' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a name is never empty (null goes back to the default)'
);
select throws_ok(
  $$ update public.profiles set display_name = repeat('a', 61) where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a name is at most 60 characters'
);
select throws_ok(
  $$ update public.profiles set avatar_path = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc/a1111111-1111-4111-8111-111111111111.webp'
     where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a picture is never another user''s file'
);
select throws_ok(
  $$ update public.profiles set role = 'owner' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '42501', null, 'the role stays unwritable'
);

-- A tagline (one line, up to 80) and a bio (up to 1000), as the profile page shows them.
select lives_ok(
  $$ update public.profiles set tagline = 'History in music', bio = E'Songs about battles.\nAnd crowns.'
     where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  'an owner sets a tagline and a bio of a few lines'
);
select results_eq(
  $$ select tagline, bio, member_since is not null from public.get_profile() $$,
  $$ values ('History in music', E'Songs about battles.\nAnd crowns.', true) $$,
  'their profile shows them, and when the account was made'
);
select throws_ok(
  $$ update public.profiles set tagline = E'two\nlines' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a tagline is one line'
);
select throws_ok(
  $$ update public.profiles set tagline = repeat('a', 81) where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a tagline is at most 80 characters'
);
select throws_ok(
  $$ update public.profiles set bio = repeat('a', 1001) where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$,
  '23514', null, 'a bio is at most 1000 characters'
);

-- Another's profile: the policy hides it, so nothing changes.
update public.profiles set display_name = 'Not Giulia' where user_id = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select is((select name from public.get_profile()), 'Giulia Verdi', 'an owner changes no one else''s name');

-- A listener changes nothing, not even their own row.
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
update public.profiles set display_name = 'Lisa', tagline = 'Listener' where user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
select is((select tagline from public.get_profile()), null, 'a listener sets no tagline');
select is((select name from public.get_profile()), 'l', 'a listener''s name stays the default: they write nothing');

-- -----------------------------------------------------------------------------
-- Pictures in Storage: the owner's own folder, by a new name each time
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp') $$,
  'an owner uploads a picture: <user_id>/<uuid>.webp'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/me.png') $$,
  '42501', null, 'any other name is refused'
);
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'cccccccc-cccc-4ccc-8ccc-cccccccccccc/a2222222-2222-4222-8222-222222222222.webp') $$,
  '42501', null, 'another user''s folder is refused'
);
select is_empty(
  $$ update storage.objects set name = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a3333333-3333-4333-8333-333333333333.webp'
     where bucket_id = 'avatars' returning 1 $$,
  'nothing is overwritten: a new picture takes a new name'
);
-- Storage sets this for its own delete requests; a bare DELETE is refused by its trigger.
select set_config('storage.allow_delete_query', 'true', true);
select results_eq(
  $$ with gone as (delete from storage.objects where bucket_id = 'avatars' returning name) select name from gone $$,
  $$ values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp') $$,
  'the owner deletes the picture they replace'
);

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values ('avatars', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/a4444444-4444-4444-8444-444444444444.webp') $$,
  '42501', null, 'a listener uploads no picture'
);

-- -----------------------------------------------------------------------------
-- What a friend reads of the owner
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select set_config('test.marco_id', public.invite_friend('Marco')::text, true);
select set_config('test.marco', invite_code, true) from public.friends where id = current_setting('test.marco_id')::uuid;

set local role anon;
select results_eq(
  $$ select name, owner_name, owner_tagline, owner_bio, owner_avatar_path, owner_google_picture
     from public.get_invitation(current_setting('test.marco')) $$,
  $$ values ('Marco', 'Anna', 'History in music', E'Songs about battles.\nAnd crowns.',
            'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.webp', null::text) $$,
  'the invitation, before sign-in, names the friend and who invited them, with their tagline, bio and picture'
);

set local role authenticated;
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select public.accept_invitation(current_setting('test.marco'));
select results_eq(
  $$ select name, approved, owner_name, owner_tagline from public.get_friendships() $$,
  $$ values ('Marco', false, 'Anna', 'History in music') $$,
  'the friendship names the owner too, with their tagline'
);

-- G invites L as well: G's Google picture comes along, and only through the functions.
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
select set_config('test.lisa_id', public.invite_friend('Lisa')::text, true);
select set_config('test.lisa', invite_code, true) from public.friends where id = current_setting('test.lisa_id')::uuid;
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select public.accept_invitation(current_setting('test.lisa'));
select results_eq(
  $$ select owner_name, owner_google_picture from public.get_friendships() where name = 'Lisa' $$,
  $$ values ('Giulia Verdi', 'https://lh3.googleusercontent.com/a/giulia') $$,
  'a Google owner''s picture is the one Google sent'
);
select is_empty($$ select 1 from public.profiles where user_id <> (select auth.uid()) $$,
  'the friend reads no profile row of the owners');

select * from finish();
rollback;
