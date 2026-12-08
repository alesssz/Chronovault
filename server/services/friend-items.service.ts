import type { FriendItem, SentKind, SharedWithMeItem } from '~~/shared/types/friend'
import type { SendItem } from '~~/shared/schemas/friend'
import { COVERS_BUCKET } from '~~/shared/utils/storage-paths'
import type { DbClient } from '../utils/auth'
import { conflict, notFound, playlistNotFound } from '../utils/errors'
import * as itemsRepo from '../repositories/friend-items.repository'
import * as friendsRepo from '../repositories/friends.repository'
import * as tracksRepo from '../repositories/tracks.repository'
import * as playlistsRepo from '../repositories/playlists.repository'
import * as storageRepo from '../repositories/storage.repository'
import { avatarUrl } from '../repositories/profiles.repository'
import { ownerCard } from './profiles.service'

/**
 * Sending tracks and playlists to friends, and the friend's Shared with me.
 * The owner sends their own items to friends who joined (approved), each
 * once; Unsend takes one back, and removing the friend takes them all. The
 * friend reaches what was sent through the share pages, whatever its
 * visibility (the database's rules, …_friend_items.sql); the service reads
 * first, to answer a missing friend or item with 404 and a friend who has
 * not joined with 409.
 */

/** The owner's view of a sent item. */
function toFriendItem(row: itemsRepo.FriendItemRow): FriendItem {
  const kind: SentKind = row.track ? 'track' : row.playlist?.purpose === 'versions' ? 'versions' : 'playlist'
  return {
    id: row.id,
    friendId: row.friend_id,
    kind,
    itemId: (row.track ?? row.playlist)!.id,
    title: (row.track ?? row.playlist)!.title,
    sentAt: row.sent_at,
  }
}

/** Everything the owner sent, newest first (the Friends page, Send to…). */
export async function listSentItems(db: DbClient): Promise<FriendItem[]> {
  return (await itemsRepo.listItemRows(db)).map(toFriendItem)
}

/**
 * Sends a track or a playlist to friends, and answers with who has it now.
 * 404 for a friend or an item that is not the owner's; 409 for a friend who
 * has not joined yet (what is sent waits for an account they reach it with).
 */
export async function sendItem(db: DbClient, userId: string, input: SendItem): Promise<FriendItem[]> {
  const friends = new Map((await friendsRepo.listFriendRows(db)).map(row => [row.id, row]))
  for (const id of input.friendIds) {
    const friend = friends.get(id)
    if (!friend) throw notFound('Friend not found')
    if (!friend.user_id || !friend.approved_at) throw conflict(`${friend.name} has not joined yet`)
  }
  if (input.trackId && !await tracksRepo.findTrackRow(db, userId, input.trackId)) throw notFound()
  if (input.playlistId && !await playlistsRepo.findPlaylistRow(db, userId, input.playlistId)) throw playlistNotFound()
  await itemsRepo.insertItemRows(db, input.friendIds, input)
  const itemId = input.trackId ?? input.playlistId
  return (await listSentItems(db)).filter(item => item.itemId === itemId)
}

/** Takes one item back from the friend it was sent to; 404 when it is not the owner's. */
export async function unsendItem(db: DbClient, id: string): Promise<void> {
  if (!await itemsRepo.deleteItemRow(db, id)) throw notFound('Not found')
}

/** What was sent to the signed-in friend, newest first, covers signed in one request. */
export async function listSharedWithMe(db: DbClient): Promise<SharedWithMeItem[]> {
  const rows = await itemsRepo.listSharedWithMeRows(db)
  const paths = [...new Set(rows.map(row => row.cover_path).filter((path): path is string => !!path))]
  const covers = paths.length ? await storageRepo.createSignedUrls(db, COVERS_BUCKET, paths) : new Map<string, string>()
  const toAvatar = (path: string) => avatarUrl(db, path)
  return rows.map(row => ({
    id: row.id,
    kind: row.track_id ? 'track' : row.purpose === 'versions' ? 'versions' : 'playlist',
    itemId: (row.track_id ?? row.playlist_id)!,
    title: row.title,
    composers: row.composers,
    durationSeconds: row.duration_seconds,
    trackCount: row.track_count,
    coverUrl: row.cover_path ? covers.get(row.cover_path) ?? null : null,
    canShare: row.can_share,
    sentAt: row.sent_at,
    from: ownerCard(row, toAvatar),
  }))
}
