-- =============================================================================
-- A third kind of listener: a friend of the owner, signed in, counted as
-- themselves (…_friend_plays_and_votes.sql). On its own: Postgres does not let
-- a new enum value be used in the transaction that adds it.
-- =============================================================================
alter type public.listener_kind add value 'friend';
