-- =============================================================================
-- Chronovault — friends and their invitations
--
-- An owner gives a friend a name and a link; the friend opens it, signs in
-- with whichever Google account they like, and the link ties that account
-- to them, waiting for the owner's approval. The owner never needs to know
-- the friend's address, and a link that reaches someone else gains them
-- nothing: whoever accepts it first waits until the owner, who sees the
-- Google address, approves or refuses.
--
-- - `friends`: one row per friend of an owner. The owner reads their rows
--   and may change only the name, or delete the row; the invitation, the
--   account and the approval change only through the functions below, so
--   none of them can be set by hand: not an account the friend never
--   chose, not an approval that skips the friend, not a link valid for a
--   year.
-- - The invitation's code is 128 random bits, valid 7 days and spent by its
--   first acceptance. It is kept as it is, for the owner to copy the link
--   again until it is accepted: a hash would make a lost link a new link,
--   and whoever reads a code anyway still waits for the owner's approval.
-- - `account_email`: the address of the account that accepted, copied
--   from auth.users then, since the owner may not read auth.users. A
--   trigger clears it, and the approval, whenever the account is untied,
--   by refuse_friend or by the account being deleted.
-- =============================================================================

create table public.friends (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid not null references auth.users (id) on delete cascade,
  name              text not null check (char_length(btrim(name)) between 1 and 60),
  invite_code       text unique check (invite_code ~ '^[0-9a-f]{32}$'),
  invite_expires_at timestamptz,
  user_id           uuid references auth.users (id) on delete set null,
  account_email     text,
  approved_at       timestamptz,
  created_at        timestamptz not null default now(),
  constraint friends_invitation_whole check ((invite_code is null) = (invite_expires_at is null)),
  constraint friends_account_whole check ((user_id is null) = (account_email is null)),
  constraint friends_approved_account check (approved_at is null or user_id is not null)
);

-- One friend per account and owner: two rows would be one person counted twice.
create unique index friends_owner_user on public.friends (owner_id, user_id);
-- The listener's side reads by account.
create index friends_user on public.friends (user_id);

alter table public.friends enable row level security;

create policy "friends: read own"
  on public.friends for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "friends: rename own"
  on public.friends for update
  to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_owner()))
  with check (owner_id = (select auth.uid()) and (select private.is_owner()));

create policy "friends: delete own"
  on public.friends for delete
  to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_owner()));

-- No insert grant: rows are made by invite_friend, with a code the owner cannot choose.
grant select, delete on table public.friends to authenticated;
grant update (name) on table public.friends to authenticated;

-- -----------------------------------------------------------------------------
-- An untied account takes its address and its approval with it. `before update
-- of user_id` fires for the foreign key's `set null` too, when the account is
-- deleted, which the check constraints would otherwise refuse.
-- -----------------------------------------------------------------------------
create function private.clear_untied_friend()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is null then
    new.account_email := null;
    new.approved_at := null;
  end if;
  return new;
end;
$$;

revoke all on function private.clear_untied_friend() from public, anon, authenticated;

create trigger friends_clear_untied
  before update of user_id on public.friends
  for each row execute function private.clear_untied_friend();

-- -----------------------------------------------------------------------------
-- The owner's side. Security definer, for the columns the owner cannot write;
-- each checks the role and the row's owner itself.
-- -----------------------------------------------------------------------------

-- invite_friend: a new friend with a link; their id.
create function public.invite_friend(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_owner() then
    raise exception 'only an owner invites friends' using errcode = '42501';
  end if;
  insert into public.friends (owner_id, name, invite_code, invite_expires_at)
  values ((select auth.uid()), btrim(p_name), encode(extensions.gen_random_bytes(16), 'hex'), now() + interval '7 days')
  returning id into v_id;
  return v_id;
end;
$$;

-- renew_invitation: a new link for one of the owner's friends, replacing any
-- unspent one. A friend who joined keeps their account until it is accepted.
create function public.renew_invitation(p_friend_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'only an owner invites friends' using errcode = '42501';
  end if;
  update public.friends
  set invite_code = encode(extensions.gen_random_bytes(16), 'hex'), invite_expires_at = now() + interval '7 days'
  where id = p_friend_id and owner_id = (select auth.uid());
  if not found then
    raise exception 'friend not found' using errcode = 'P0002';
  end if;
end;
$$;

-- approve_friend: the account that accepted may now reach what the owner sends
-- the friend. Approving again changes nothing.
create function public.approve_friend(p_friend_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'only an owner approves friends' using errcode = '42501';
  end if;
  update public.friends
  set approved_at = coalesce(approved_at, now())
  where id = p_friend_id and owner_id = (select auth.uid()) and user_id is not null;
  if not found then
    raise exception 'no account waiting' using errcode = 'P0002';
  end if;
end;
$$;

-- refuse_friend: unties the account waiting for approval, which is left a listener
-- with nothing; the friend is invited again, with a new link to make.
create function public.refuse_friend(p_friend_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception 'only an owner refuses friends' using errcode = '42501';
  end if;
  update public.friends
  set user_id = null
  where id = p_friend_id and owner_id = (select auth.uid())
    and user_id is not null and approved_at is null;
  if not found then
    raise exception 'no account waiting' using errcode = 'P0002';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- The friend's side
-- -----------------------------------------------------------------------------

-- get_invitation: the name on an unspent, unexpired link, for the invitation
-- page before sign-in. No row otherwise: an unknown, expired and spent code
-- look the same.
create function public.get_invitation(p_code text)
returns table (name text)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name from public.friends f
  where f.invite_code = p_code
    and f.invite_expires_at > now();
$$;

-- accept_invitation: ties the signed-in listener to the friend and spends the
-- code; the account waits for approval, unless it is the one already approved
-- (the friend following a new link with the same account). An account the
-- friend had before is untied: what was sent stays, being the friend's.
-- An owner cannot accept (an owner's account is never anyone's friend); an
-- account already tied to another friend of the same owner gets 23505.
create function public.accept_invitation(p_code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_friend_id uuid;
  v_owner_id uuid;
begin
  if v_user is null or private.is_owner() then
    raise exception 'only a listener accepts an invitation' using errcode = '42501';
  end if;

  -- Locked: of two acceptances at once, the second finds the code spent.
  select f.id, f.owner_id into v_friend_id, v_owner_id
  from public.friends f
  where f.invite_code = p_code
    and f.invite_expires_at > now()
  for update;
  if not found then
    raise exception 'invitation not found' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.friends f
    where f.owner_id = v_owner_id and f.user_id = v_user and f.id <> v_friend_id
  ) then
    raise exception 'already a friend of this owner' using errcode = '23505';
  end if;

  update public.friends f
  set invite_code = null,
      invite_expires_at = null,
      user_id = v_user,
      account_email = (select u.email from auth.users u where u.id = v_user),
      approved_at = case when f.user_id = v_user then f.approved_at end
  where f.id = v_friend_id;
end;
$$;

-- get_friendships: the signed-in account's place with each owner who invited
-- it: the name the owner gave the friend, and whether the owner approved.
create function public.get_friendships()
returns table (name text, approved boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select f.name, f.approved_at is not null
  from public.friends f
  where f.user_id = (select auth.uid())
  order by f.created_at;
$$;

revoke all on function public.invite_friend(text) from public, anon, authenticated;
revoke all on function public.renew_invitation(uuid) from public, anon, authenticated;
revoke all on function public.approve_friend(uuid) from public, anon, authenticated;
revoke all on function public.refuse_friend(uuid) from public, anon, authenticated;
revoke all on function public.get_invitation(text) from public, anon, authenticated;
revoke all on function public.accept_invitation(text) from public, anon, authenticated;
revoke all on function public.get_friendships() from public, anon, authenticated;

grant execute on function public.invite_friend(text) to authenticated;
grant execute on function public.renew_invitation(uuid) to authenticated;
grant execute on function public.approve_friend(uuid) to authenticated;
grant execute on function public.refuse_friend(uuid) to authenticated;
grant execute on function public.get_invitation(text) to anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.get_friendships() to authenticated;
