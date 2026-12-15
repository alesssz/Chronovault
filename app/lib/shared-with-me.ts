import type { Person, SharedWithMeItem } from '~~/shared/types/friend'
import { sharePagePath } from '~~/shared/utils/share-paths'

/** One sender's part of Shared with me: who, and what they sent, newest first. */
export interface SenderGroup {
  from: Person
  items: SharedWithMeItem[]
}

/**
 * The items under each sender, senders in the order of their newest item
 * (the API gives the items newest first). A sender is told apart by their
 * card: the API names no owner's id to a friend.
 */
export function groupBySender(items: readonly SharedWithMeItem[]): SenderGroup[] {
  const groups = new Map<string, SenderGroup>()
  for (const item of items) {
    const key = JSON.stringify([item.from.name, item.from.tagline, item.from.pictureUrl])
    const group = groups.get(key)
    if (group) group.items.push(item)
    else groups.set(key, { from: item.from, items: [item] })
  }
  return [...groups.values()]
}

/** The line under an item's title: a track's composers and length, a playlist's or group's size. */
export function itemDetail(item: SharedWithMeItem, formatDuration: (seconds: number) => string): string {
  if (item.kind === 'track') {
    return [item.composers, item.durationSeconds ? formatDuration(item.durationSeconds) : null].filter(Boolean).join(' · ')
  }
  const count = item.trackCount ?? 0
  return item.kind === 'versions'
    ? `Versions · ${count} ${count === 1 ? 'version' : 'versions'}`
    : `Playlist · ${count} ${count === 1 ? 'track' : 'tracks'}`
}

/** The page an item opens on: the share pages, which open to the friend it was sent to whatever its visibility. */
export function itemPath(item: SharedWithMeItem): string {
  return sharePagePath(item.kind === 'track' ? 'track' : 'playlist', item.itemId)
}
