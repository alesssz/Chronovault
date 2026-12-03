-- =============================================================================
-- Friends and invitations (pgTAP, …_friends.sql): an invitation ties one
-- listener's account to the friend, once, waiting for the owner's approval;
-- an expired or spent code changes nothing; a new link replaces the account
-- and waits again; owners approve and refuse their own friends only, and set
-- no account by hand; a listener reads no `friends` row.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(46);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): owners O and P, listeners L, M and N.
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'o@test.local'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'p@test.local'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'l@listen.local'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'm@listen.local'),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'n@listen.local');

-- Owners of their libraries: a new user starts as a listener (…_listener_role.sql).
update public.profiles set role = 'owner'
where user_id in (select id from auth.users where email like '%@test.local');

set local role authenticated;

-- The claims of a user, as their session would carry them.
create function pg_temp.sign_in(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

-- A new link for a friend, and its code as the owner reads it.
create function pg_temp.renew(p_friend uuid) returns text language sql as $$
  select public.renew_invitation(p_friend);
  select invite_code from public.friends where id = p_friend;
$$;

-- -----------------------------------------------------------------------------
-- The owner invites
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select set_config('test.marco_id', public.invite_friend('  Marco ')::text, true);
select set_config('test.marco', invite_code, true) from public.friends where id = current_setting('test.marco_id')::uuid;

select matches(current_setting('test.marco'), '^[0-9a-f]{32}$', 'the owner reads the link''s code: 128 random bits, in hex');

select results_eq(
  $$ select name, user_id, approved_at, invite_expires_at > now() + interval '6 days 23 hours'
     from public.friends $$,
  $$ values ('Marco', null::uuid, null::timestamptz, true) $$,
  'the owner reads the new friend, named without the spaces around, invited for 7 days'
);

select throws_ok(
  $$ update public.friends set invite_code = repeat('0', 32) $$,
  '42501', null,
  'the owner cannot choose a code'
);

select throws_ok(
  $$ insert into public.friends (owner_id, name) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'By hand') $$,
  '42501', null,
  'the owner makes no friend by hand (only invite_friend, with a code they cannot choose)'
);

select throws_ok(
  $$ update public.friends set user_id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' $$,
  '42501', null,
  'the owner cannot tie an account to a friend'
);

select throws_ok(
  $$ update public.friends set approved_at = now() $$,
  '42501', null,
  'nor approve one by hand'
);

select throws_ok(
  $$ update public.friends set invite_expires_at = now() + interval '1 year' $$,
  '42501', null,
  'nor make a link last longer'
);

select throws_ok(
  $$ select public.invite_friend(repeat('x', 61)) $$,
  '23514', null,
  'a name is at most 60 characters'
);

-- -----------------------------------------------------------------------------
-- The invitation page, before sign-in
-- -----------------------------------------------------------------------------
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role": "anon"}', true);

select results_eq(
  $$ select name from public.get_invitation(current_setting('test.marco')) $$,
  $$ values ('Marco') $$,
  'anyone with the link reads the friend''s name'
);

select is_empty(
  $$ select name from public.get_invitation(repeat('0', 32)) $$,
  'an unknown code reads nothing'
);

select throws_ok(
  $$ select public.accept_invitation(current_setting('test.marco')) $$,
  '42501', null,
  'a visitor without an account cannot accept'
);

reset role;
set local role authenticated;

-- -----------------------------------------------------------------------------
-- The listener accepts, and waits
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select is_empty($$ select 1 from public.friends $$, 'a listener reads no friends row');

select throws_ok(
  $$ select public.invite_friend('Someone') $$,
  '42501', null,
  'a listener cannot invite'
);

select lives_ok(
  $$ select public.accept_invitation(current_setting('test.marco')) $$,
  'the listener accepts the invitation'
);

select results_eq(
  $$ select name, approved from public.get_friendships() $$,
  $$ values ('Marco', false) $$,
  'and waits for approval, under the name the owner gave'
);

select is_empty($$ select 1 from public.friends $$, 'still reading no friends row');

select pg_temp.sign_in('dddddddd-dddd-4ddd-8ddd-dddddddddddd');

select throws_ok(
  $$ select public.accept_invitation(current_setting('test.marco')) $$,
  'P0002', 'invitation not found',
  'a second account using the same link is refused'
);

select is_empty(
  $$ select name from public.get_invitation(current_setting('test.marco')) $$,
  'and the page shows a spent code as unknown'
);

select is_empty($$ select 1 from public.get_friendships() $$, 'the second account is nobody''s friend');

select throws_ok(
  $$ select public.approve_friend(current_setting('test.marco_id')::uuid) $$,
  '42501', null,
  'a listener cannot approve'
);

-- -----------------------------------------------------------------------------
-- The owner approves their own friends only
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('cccccccc-cccc-4ccc-8ccc-cccccccccccc');

select throws_ok(
  $$ select public.approve_friend(current_setting('test.marco_id')::uuid) $$,
  'P0002', null,
  'another owner cannot approve the friend'
);

select throws_ok(
  $$ select public.refuse_friend(current_setting('test.marco_id')::uuid) $$,
  'P0002', null,
  'nor refuse them'
);

select throws_ok(
  $$ select public.renew_invitation(current_setting('test.marco_id')::uuid) $$,
  'P0002', null,
  'nor make them a new link'
);

select is_empty($$ select 1 from public.friends $$, 'nor read them');

select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select results_eq(
  $$ select user_id, account_email, approved_at, invite_code, invite_expires_at from public.friends $$,
  $$ values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, 'l@listen.local', null::timestamptz, null::text, null::timestamptz) $$,
  'the owner sees the account waiting, with its address, and the code spent'
);

select lives_ok(
  $$ select public.approve_friend(current_setting('test.marco_id')::uuid) $$,
  'the owner approves'
);

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');

select results_eq(
  $$ select name, approved from public.get_friendships() $$,
  $$ values ('Marco', true) $$,
  'the friend is approved'
);

-- -----------------------------------------------------------------------------
-- A new link: the same account keeps its approval, another replaces it and waits
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select set_config('test.marco', pg_temp.renew(current_setting('test.marco_id')::uuid), true);

select results_eq(
  $$ select user_id, approved_at is not null from public.friends $$,
  $$ values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'::uuid, true) $$,
  'a new link leaves the joined account in place until it is accepted'
);

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select lives_ok($$ select public.accept_invitation(current_setting('test.marco')) $$, 'the friend follows the new link with the same account');
select results_eq(
  $$ select approved from public.get_friendships() $$,
  $$ values (true) $$,
  'and stays approved'
);

select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select set_config('test.marco', pg_temp.renew(current_setting('test.marco_id')::uuid), true);

select pg_temp.sign_in('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select lives_ok($$ select public.accept_invitation(current_setting('test.marco')) $$, 'a new account follows another new link');
select results_eq(
  $$ select name, approved from public.get_friendships() $$,
  $$ values ('Marco', false) $$,
  'and waits for approval'
);

select pg_temp.sign_in('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
select is_empty($$ select 1 from public.get_friendships() $$, 'the old account is left an empty listener');

-- -----------------------------------------------------------------------------
-- Refusing
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select lives_ok($$ select public.refuse_friend(current_setting('test.marco_id')::uuid) $$, 'the owner refuses the account waiting');

select results_eq(
  $$ select user_id, account_email, approved_at, invite_code from public.friends $$,
  $$ values (null::uuid, null::text, null::timestamptz, null::text) $$,
  'the friend is invited again, with no account and no link'
);

select pg_temp.sign_in('dddddddd-dddd-4ddd-8ddd-dddddddddddd');
select is_empty($$ select 1 from public.get_friendships() $$, 'the refused account is left with nothing');

-- -----------------------------------------------------------------------------
-- Expired codes, owners, and an account that is already a friend
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
select set_config('test.marco', pg_temp.renew(current_setting('test.marco_id')::uuid), true);
select set_config('test.anna_id', public.invite_friend('Anna')::text, true);
select set_config('test.anna', invite_code, true) from public.friends where id = current_setting('test.anna_id')::uuid;
select set_config('test.anna_old', current_setting('test.anna'), true);
select set_config('test.anna', pg_temp.renew(current_setting('test.anna_id')::uuid), true);

select is_empty(
  $$ select name from public.get_invitation(current_setting('test.anna_old')) $$,
  'a new link replaces the unspent one'
);

select throws_ok(
  $$ select public.accept_invitation(current_setting('test.anna')) $$,
  '42501', null,
  'an owner cannot accept an invitation'
);

reset role;
-- By id: the local database may hold a Marco of its own, outside this transaction's fixtures.
update public.friends set invite_expires_at = now() - interval '1 second' where id = current_setting('test.marco_id')::uuid;
set local role authenticated;

select pg_temp.sign_in('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee');

select throws_ok(
  $$ select public.accept_invitation(current_setting('test.marco')) $$,
  'P0002', 'invitation not found',
  'an expired code is refused'
);

select is_empty(
  $$ select name from public.get_invitation(current_setting('test.marco')) $$,
  'and the page shows it as unknown'
);

select lives_ok($$ select public.accept_invitation(current_setting('test.anna')) $$, 'a listener accepts Anna''s invitation');

reset role;
update public.friends set invite_expires_at = now() + interval '1 day' where id = current_setting('test.marco_id')::uuid;
set local role authenticated;

select throws_ok(
  $$ select public.accept_invitation(current_setting('test.marco')) $$,
  '23505', null,
  'the same account cannot be a second friend of the same owner'
);

-- -----------------------------------------------------------------------------
-- Renaming, deleting an account, removing a friend
-- -----------------------------------------------------------------------------
select pg_temp.sign_in('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

select results_eq(
  $$ update public.friends set name = 'Anna B.' where name = 'Anna' returning name $$,
  $$ values ('Anna B.') $$,
  'the owner renames a friend'
);

reset role;
delete from auth.users where id = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

select results_eq(
  $$ select user_id, account_email, approved_at from public.friends where id = current_setting('test.anna_id')::uuid $$,
  $$ values (null::uuid, null::text, null::timestamptz) $$,
  'a deleted account is untied from its friend, its address with it'
);

set local role authenticated;

select lives_ok($$ delete from public.friends $$, 'the owner removes their friends');

reset role;

-- The owner's own: the local database may hold friends of its own users.
select is_empty($$ select 1 from public.friends where owner_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' $$, 'and they are gone');

select * from finish();
rollback;
