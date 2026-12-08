import type { PlaylistPurpose } from '~~/shared/types/playlist'
import type { DbClient } from '../utils/auth'
import { toHttpError } from '../utils/errors'
import type { OwnerCardColumns } from './friends.repository'

/**
 * Access to `friend_items`, what owners sent their friends
 * (supabase/migrations/…_friend_items.sql). The owner reads, adds and
 * removes rows of their own friends and items under RLS, which also refuses
 * a friend who has not joined; the friend reads through
 * get_shared_with_me(), which gives the shareable fields only.
 */

/** A sent item as the owner lists it, with the title of what it points to. */
export interface FriendItemRow {
  id: string
  friend_id: string
  sent_at: string
  track: { id: string, title: string } | null
  playlist: { id: string, title: string, purpose: PlaylistPurpose } | null
}

/** What get_shared_with_me() returns, one row per item sent to the signed-in friend. */
export interface SharedWithMeRow extends OwnerCardColumns {
  id: string
  sent_at: string
  track_id: string | null
  playlist_id: string | null
  purpose: PlaylistPurpose | null
  title: string
  composers: string | null
  duration_seconds: number | null
  track_count: number | null
  cover_path: string | null
  can_share: boolean
}

/** Everything the owner sent, newest first. */
export async function listItemRows(db: DbClient): Promise<FriendItemRow[]> {
  const { data, error } = await db
    .from('friend_items')
    .select('id, friend_id, sent_at, track:tracks(id, title), playlist:playlists(id, title, purpose)')
    .order('sent_at', { ascending: false })
    .order('id')
    .overrideTypes<FriendItemRow[], { merge: false }>()
  if (error) throw toHttpError(error, 'friendItems.list')
  return data
}

/** Sends one item to friends; one already sent to a friend is left as it is. */
export async function insertItemRows(db: DbClient, friendIds: string[], item: { trackId?: string, playlistId?: string }): Promise<void> {
  const rows = friendIds.map(friendId => ({ friend_id: friendId, track_id: item.trackId ?? null, playlist_id: item.playlistId ?? null }))
  const { error } = await db
    .from('friend_items')
    .upsert(rows, { onConflict: item.trackId ? 'friend_id,track_id' : 'friend_id,playlist_id', ignoreDuplicates: true })
  if (error) throw toHttpError(error, 'friendItems.insert')
}

/** Unsends one item; false when it is not the owner's (or already gone). */
export async function deleteItemRow(db: DbClient, id: string): Promise<boolean> {
  const { data, error } = await db.from('friend_items').delete().eq('id', id).select('id')
  if (error) throw toHttpError(error, 'friendItems.delete')
  return data.length > 0
}

/** What was sent to the signed-in friend, approved, newest first. */
export async function listSharedWithMeRows(db: DbClient): Promise<SharedWithMeRow[]> {
  const { data, error } = await db.rpc('get_shared_with_me')
  if (error) throw toHttpError(error, 'sharedWithMe.list')
  return data as SharedWithMeRow[]
}
