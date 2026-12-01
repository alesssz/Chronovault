-- =============================================================================
-- Seed for LOCAL development only (run by `supabase db reset`).
-- Creates a demo user:  demo@chronovault.local / chronovault
--
-- A reset wipes the local database (every account and track): it only runs
-- with an explicit `pnpm db:reset` / `pnpm db:reset:database` (or their make
-- targets), each asking first. New migrations are
-- applied with `pnpm db:migrate`, which keeps the data.
-- The user is inserted straight into Supabase's auth schema (password hashed
-- with bcrypt, email already confirmed) plus its email identity, and made an
-- owner: a new user starts as a listener (…_listener_role.sql), and the seed
-- runs after the migrations, which made the accounts existing then owners.
-- =============================================================================

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
) values (
  '00000000-0000-0000-0000-000000000000',
  '11111111-1111-4111-8111-111111111111',
  'authenticated', 'authenticated',
  'demo@chronovault.local',
  extensions.crypt('chronovault', extensions.gen_salt('bf')),
  now(),
  '{"provider": "email", "providers": ["email"]}', '{}',
  now(), now(), '', '', '', ''
);

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
) values (
  gen_random_uuid(),
  '11111111-1111-4111-8111-111111111111',
  '11111111-1111-4111-8111-111111111111',
  '{"sub": "11111111-1111-4111-8111-111111111111", "email": "demo@chronovault.local"}',
  'email', now(), now(), now()
);

update public.profiles set role = 'owner'
where user_id = '11111111-1111-4111-8111-111111111111';
