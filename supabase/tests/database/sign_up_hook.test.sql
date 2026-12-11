-- =============================================================================
-- The Before User Created hook and invitations (pgTAP, …_friend_email_sign_up.sql):
-- an email sign-up gets in only with an invitation code that still works,
-- whatever else it carries; Google's new accounts get in without one; the
-- hook reads the invitations as its owner, since Supabase Auth's own role
-- (which calls it) has no grant on them.
-- Run with:  make db-test   (or: pnpm test:db)
-- Everything runs in a transaction that is rolled back: the DB stays clean.
-- =============================================================================
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

-- -----------------------------------------------------------------------------
-- Fixtures (inserted as superuser): owner O with three friends, one per state
-- of their link: working, expired, spent (accepted, so no code left).
-- -----------------------------------------------------------------------------
insert into auth.users (id, instance_id, aud, role, email) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'o@test.local');
update public.profiles set role = 'owner' where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

insert into public.friends (owner_id, name, invite_code, invite_expires_at) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Working', repeat('a', 32), now() + interval '7 days'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Expired', repeat('b', 32), now() - interval '1 minute'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Spent', null, null);

/** The event Supabase Auth sends for a new account of `provider`, with `metadata` as its user_metadata. */
create function pg_temp.sign_up(provider text, metadata jsonb) returns jsonb
language sql as $$
  select jsonb_build_object('user', jsonb_build_object(
    'email', 'friend@example.com',
    'app_metadata', jsonb_build_object('provider', provider),
    'user_metadata', metadata
  ));
$$;

/** The hook's refusal. */
create function pg_temp.refused() returns jsonb
language sql as $$
  select '{"error": {"http_code": 403, "message": "This invitation no longer works: ask for a new link."}}'::jsonb;
$$;

-- -----------------------------------------------------------------------------
-- Supabase Auth calls it as supabase_auth_admin, which reads no invitation
-- itself: the hook does, as its owner. (The tests cannot take that role.)
-- -----------------------------------------------------------------------------
select ok(
  not has_table_privilege('supabase_auth_admin', 'public.friends', 'select'),
  'Supabase Auth''s role has no grant on the invitations'
);

select ok(
  (select p.prosecdef from pg_proc p where p.oid = 'public.hook_before_user_created(jsonb)'::regprocedure),
  'so the hook reads them as its owner (security definer)'
);

-- -----------------------------------------------------------------------------
-- What gets in
-- -----------------------------------------------------------------------------
select is(
  public.hook_before_user_created(pg_temp.sign_up('email', jsonb_build_object('invitation', repeat('a', 32)))),
  '{}'::jsonb,
  'an email sign-up with a working invitation code gets in'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('email', jsonb_build_object('invitation', repeat('b', 32)))),
  pg_temp.refused(),
  'an expired code keeps it out'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('email', jsonb_build_object('invitation', repeat('c', 32)))),
  pg_temp.refused(),
  'an unknown code (a spent one has none left) keeps it out'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('email', '{}'::jsonb)),
  pg_temp.refused(),
  'no code keeps it out'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('email', jsonb_build_object('invitation', null))),
  pg_temp.refused(),
  'a null code keeps it out'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('email', jsonb_build_object('invitation', jsonb_build_array(repeat('a', 32))))),
  pg_temp.refused(),
  'a working code inside something else than a string keeps it out'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('phone', jsonb_build_object('invitation', repeat('a', 32)))),
  pg_temp.refused(),
  'a working code lets in email sign-ups only, not another provider'
);

select is(
  public.hook_before_user_created(pg_temp.sign_up('google', '{}'::jsonb)),
  '{}'::jsonb,
  'a new Google account gets in without a code, as before'
);

select is(
  (select count(*)::int from public.friends where invite_code = repeat('a', 32)),
  1,
  'checking a code does not spend it: accept_invitation does, once signed in'
);

select * from finish();
rollback;
