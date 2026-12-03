import type { Tables } from '~~/shared/types/database.types'
import type { DbClient } from '../utils/auth'
import { toHttpError } from '../utils/errors'

/**
 * Access to the `friends` table and its functions
 * (supabase/migrations/…_friends.sql).
 *
 * The owner reads their friends and renames or deletes them straight
 * through the table, under RLS. Everything else goes through `security
 * definer` functions that check the role and the row's owner themselves:
 * the invitation's code (made by the database), the
 * account that accepted it and the approval are columns nobody writes by
 * hand. The friend's side never reads the table: only the name on a valid
 * link, and their own friendships.
 */

/** A friend row as the API needs it. */
export type FriendRow = Pick<Tables<'friends'>, 'id' | 'name' | 'user_id' | 'account_email' | 'approved_at' | 'invite_code' | 'invite_expires_at' | 'created_at'>

/** An owner's profile card, as get_invitation() and get_friendships() give it with the friend's row. */
export interface OwnerCardColumns {
  owner_name: string
  owner_tagline: string | null
  owner_bio: string | null
  owner_avatar_path: string | null
  owner_google_picture: string | null
}

/** A listener's place with an owner, as get_friendships() returns it: the owner's card with it. */
export interface FriendshipRow extends OwnerCardColumns {
  name: string
  approved: boolean
}

/** What get_invitation() returns: the friend's name, and who invited them. */
export interface InvitationRow extends OwnerCardColumns {
  name: string
}

/** Columns read from `friends`. */
const FRIEND_COLUMNS = 'id, name, user_id, account_email, approved_at, invite_code, invite_expires_at, created_at'

// --- The owner -----------------------------------------------------------------------

/** The owner's friends, newest first (RLS: their own; a few dozen at most, one request). */
export async function listFriendRows(db: DbClient): Promise<FriendRow[]> {
  const { data, error } = await db.from('friends').select(FRIEND_COLUMNS).order('created_at', { ascending: false }).order('id')
  if (error) throw toHttpError(error, 'friends.list')
  return data
}

/** One of the owner's friends, or null: an unknown id, or another owner's (RLS). */
export async function findFriendRow(db: DbClient, id: string): Promise<FriendRow | null> {
  const { data, error } = await db.from('friends').select(FRIEND_COLUMNS).eq('id', id).maybeSingle()
  if (error) throw toHttpError(error, 'friends.find')
  return data
}

/** Makes a friend with a link valid 7 days; their id. 403 for a listener. */
export async function insertFriend(db: DbClient, name: string): Promise<string> {
  const { data, error } = await db.rpc('invite_friend', { p_name: name })
  if (error) throw toHttpError(error, 'friends.invite')
  return data
}

/** A new link for one of the owner's friends, replacing any unspent one. 404 for another owner's. */
export async function renewInvitation(db: DbClient, id: string): Promise<void> {
  const { error } = await db.rpc('renew_invitation', { p_friend_id: id })
  if (error) throw toHttpError(error, 'friends.renew')
}

/** Approves the account that accepted the friend's link. 404 when none did, or for another owner's friend. */
export async function approveFriend(db: DbClient, id: string): Promise<void> {
  const { error } = await db.rpc('approve_friend', { p_friend_id: id })
  if (error) throw toHttpError(error, 'friends.approve')
}

/** Unties the account waiting for approval. 404 when none waits, or for another owner's friend. */
export async function refuseFriend(db: DbClient, id: string): Promise<void> {
  const { error } = await db.rpc('refuse_friend', { p_friend_id: id })
  if (error) throw toHttpError(error, 'friends.refuse')
}

/** Renames one of the owner's friends (the only column they may update). 404 when not theirs (RLS). */
export async function updateFriendName(db: DbClient, id: string, name: string): Promise<FriendRow> {
  // The renamed row, read back in the same request (none: not the owner's, PGRST116 → 404).
  const { data, error } = await db.from('friends').update({ name }).eq('id', id).select(FRIEND_COLUMNS).single()
  if (error) throw toHttpError(error, 'friends.rename')
  return data
}

/** Deletes one of the owner's friends; true when a row went, false when none of theirs had that id. */
export async function deleteFriendRow(db: DbClient, id: string): Promise<boolean> {
  const { data, error } = await db.from('friends').delete().eq('id', id).select('id')
  if (error) throw toHttpError(error, 'friends.delete')
  return data.length > 0
}

// --- The friend ----------------------------------------------------------------------

/** The friend's name on an unspent, unexpired link and who invited them, or null (anyone, signed in or not). */
export async function findInvitation(db: DbClient, code: string): Promise<InvitationRow | null> {
  const { data, error } = await db.rpc('get_invitation', { p_code: code }).maybeSingle()
  if (error) throw toHttpError(error, 'invitations.find')
  return data
}

/**
 * Ties the signed-in listener to the link's friend, waiting for approval, and
 * spends the code: 404 for an unknown, expired or spent code, 403 for an
 * owner, 409 for an account already tied to another friend of that owner.
 */
export async function acceptInvitation(db: DbClient, code: string): Promise<void> {
  const { error } = await db.rpc('accept_invitation', { p_code: code })
  if (error) throw toHttpError(error, 'invitations.accept')
}

/** The signed-in account's friendships, oldest first. */
export async function listFriendshipRows(db: DbClient): Promise<FriendshipRow[]> {
  const { data, error } = await db.rpc('get_friendships')
  if (error) throw toHttpError(error, 'friendships.list')
  return data
}

/** How many friends the owner has, whatever their state. */
export async function countFriends(db: DbClient): Promise<number> {
  const { count, error } = await db.from('friends').select('id', { count: 'exact', head: true })
  if (error) throw toHttpError(error, 'friends.count')
  return count ?? 0
}
