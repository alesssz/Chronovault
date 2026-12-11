-- =============================================================================
-- Friends join with an email and a password too, not only with Google.
--
-- The Before User Created hook (…_listener_role.sql) let in Google's new
-- accounts alone. It now also lets in an email sign-up that carries an
-- invitation code still working (unspent and unexpired), sent by the
-- invitation page in the sign-up's metadata (`user_metadata.invitation`).
-- Anything else is refused as before: the password form and the API make no
-- account that no invitation reached.
--
-- The code is only checked here; accept_invitation spends it once the address
-- is confirmed and the friend signed in, as for Google. Confirming the address
-- (Confirm email, on in production) keeps whoever holds a link from making an
-- account on someone else's address.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Security definer, to read `friends` as its owner: Supabase Auth calls the
-- hook as supabase_auth_admin, which has no grant on the table, and granting
-- one would need a policy for that role too. Still callable by
-- supabase_auth_admin alone (the grants of the first version stay with
-- `create or replace`). A query that failed would refuse every sign-up,
-- Google's too: it is one indexed lookup (`invite_code` is unique).
-- -----------------------------------------------------------------------------
create or replace function public.hook_before_user_created(event jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when event -> 'user' -> 'app_metadata' ->> 'provider' = 'google' then '{}'::jsonb
    when event -> 'user' -> 'app_metadata' ->> 'provider' = 'email'
      and exists (
        select 1
        from public.friends f
        where f.invite_code = event -> 'user' -> 'user_metadata' ->> 'invitation'
          and f.invite_expires_at > now()
      ) then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'This invitation no longer works: ask for a new link.'
    ))
  end;
$$;
