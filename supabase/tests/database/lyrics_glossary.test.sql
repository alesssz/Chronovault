-- =============================================================================
-- A track's glossary (pgTAP, …_lyrics_glossary.sql): every track has one,
-- empty to begin with; the owner stores entries of the API's shape and size,
-- nothing bigger or shaped otherwise; a visitor with a link reads it with the
-- lyrics, on the track's page and through a playlist.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): user A, an unlisted track in an unlisted playlist
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'a@test.local');

-- Owners of their libraries: a new user starts as a listener (…_listener_role.sql).
update public.profiles set role = 'owner'
where user_id in (select id from auth.users where email like '%@test.local');

insert into public.tracks (id, user_id, title, audio_path, mime_type, size_bytes, visibility) values
  ('a1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Teutoburg',
   'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/a1111111-1111-4111-8111-111111111111.flac', 'audio/flac', 1, 'unlisted');

insert into public.playlists (id, user_id, title, visibility) values
  ('b1111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Germania', 'unlisted');
insert into public.playlist_tracks (playlist_id, track_id, position) values
  ('b1111111-1111-4111-8111-111111111111', 'a1111111-1111-4111-8111-111111111111', 0);

select is(
  (select lyrics_glossary from public.tracks where id = 'a1111111-1111-4111-8111-111111111111'),
  '[]'::jsonb,
  'a track starts with an empty glossary'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "role": "authenticated"}', true);

-- -----------------------------------------------------------------------------
-- The owner writes it through the Data API: the API's shape and limits only
-- -----------------------------------------------------------------------------
select lives_ok(
  $$ update public.tracks set lyrics_glossary = (
       select jsonb_agg(jsonb_build_object(
         'term', repeat('è', 200), 'language', repeat('è', 60), 'translation', repeat('è', 500), 'note', repeat('è', 1000)))
       from generate_series(1, 100))
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  'the largest glossary the API takes is stored'
);
select lives_ok(
  $$ update public.tracks set lyrics_glossary = '[{"term": "*wulfaz", "language": null, "translation": "wolf", "note": null}]'
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  'an entry without a language or a note is stored'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = (
       select jsonb_agg('{"term": "a", "language": null, "translation": "b", "note": null}'::jsonb) from generate_series(1, 101))
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'more than 100 entries are refused'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = jsonb_build_array(jsonb_build_object(
       'term', 'a', 'language', null, 'translation', repeat('a', 501), 'note', null))
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'a translation over 500 characters is refused'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = jsonb_build_array(jsonb_build_object(
       'term', 'a', 'language', repeat('a', 61), 'translation', 'b', 'note', null))
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'a language over 60 characters is refused'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = '[{"term": "a", "language": null, "translation": "b", "note": null, "padding": "x"}]'
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'an entry with a key of its own is refused (no room for hidden data)'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = '[{"term": "a", "translation": "b"}]'
     where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'an entry missing a key is refused'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = '{"term": "a"}' where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23514', null,
  'a glossary that is not a list is refused'
);
select throws_ok(
  $$ update public.tracks set lyrics_glossary = null where id = 'a1111111-1111-4111-8111-111111111111' $$,
  '23502', null,
  'no glossary is an empty one, never null'
);

-- -----------------------------------------------------------------------------
-- A visitor with the link reads it with the lyrics
-- -----------------------------------------------------------------------------
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select is(
  (select lyrics_glossary from public.get_shared_track('a1111111-1111-4111-8111-111111111111')),
  '[{"term": "*wulfaz", "language": null, "translation": "wolf", "note": null}]'::jsonb,
  'the track''s share page gives the glossary'
);
select is(
  (select lyrics_glossary from public.get_shared_playlist_tracks('b1111111-1111-4111-8111-111111111111')),
  '[{"term": "*wulfaz", "language": null, "translation": "wolf", "note": null}]'::jsonb,
  'a shared playlist gives its tracks'' glossaries'
);

select * from finish();
rollback;
