/**
 * Makes the accounts the tests sign up owners, and confirmed, for the length of a run
 * (Playwright's globalSetup; the function it returns is the teardown).
 *
 * Every new account starts as a listener (…_listener_role.sql), and the tests sign up through the
 * app like anyone (signUp in helpers.ts), so their accounts would have no library. A trigger on
 * `public.profiles`, in a schema of its own in the local database only, gives the owner role to
 * the addresses signUp makes (`e2e-…@chronovault.test`) as their profile is written, before the
 * first page loads, except those it makes listeners on purpose (`e2e-listener-…`). The real path,
 * a new account as a listener, is the pgTAP tests' (listener_role.test.sql).
 *
 * New accounts must confirm their address before they sign in (Confirm email, on locally as in
 * production), and the tests sign in right after signing up. A trigger on `auth.users` confirms
 * the same addresses as they are made, except `e2e-listener-confirm-…`: the friend who joins from
 * an invitation and follows the email's link (invitation.spec.ts). Auth still sends each one its
 * email, which Mailpit keeps.
 *
 * Unlike the deletion of the test accounts, a failure here stops the run: without it every test
 * would fail on a library it cannot load.
 */
import { runSql } from './local-db'

const INSTALL_SQL = `
set client_min_messages = warning;
create schema if not exists e2e;

create or replace function e2e.make_owner()
returns trigger
language plpgsql
as $$
begin
  if exists (
    select 1 from auth.users u
    where u.id = new.user_id
      and u.email like 'e2e-%@chronovault.test'
      and u.email not like 'e2e-listener-%'
  ) then
    new.role := 'owner';
  end if;
  return new;
end;
$$;

drop trigger if exists e2e_make_owner on public.profiles;
create trigger e2e_make_owner
  before insert on public.profiles
  for each row execute function e2e.make_owner();

create or replace function e2e.confirm_email()
returns trigger
language plpgsql
as $$
begin
  if new.email like 'e2e-%@chronovault.test' and new.email not like 'e2e-listener-confirm-%' then
    new.email_confirmed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists e2e_confirm_email on auth.users;
create trigger e2e_confirm_email
  before insert on auth.users
  for each row execute function e2e.confirm_email();
`

export default function makeTestAccountsOwners(): () => void {
  runSql(INSTALL_SQL)
  return () => {
    try {
      runSql('set client_min_messages = warning; drop schema if exists e2e cascade;')
    }
    catch (error) {
      // The next run replaces it anyway.
      console.warn(`⚠ The e2e owner trigger was not removed: ${(error as Error).message.split('\n')[0]}`)
    }
  }
}
