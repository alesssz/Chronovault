import type { Friend, FriendItem, SentKind } from '~~/shared/types/friend'

/**
 * What the Friends page shows of a friend, from the API's status and their
 * link: the API's `invited` splits in three, since what the owner can do
 * differs (copy the link, or make a new one).
 *
 * - `invited`: a link waits to be accepted, and still works;
 * - `expired`: the link stopped working;
 * - `unlinked`: no link (an account was refused, which spends it);
 * - `waiting`: an account accepted, and waits for the owner's approval;
 * - `joined`: the owner approved that account.
 */
export type FriendState = 'invited' | 'expired' | 'unlinked' | 'waiting' | 'joined'

/** The friend's state at `now` (ms since the epoch, for tests; the current time by default). */
export function friendState(friend: Friend, now = Date.now()): FriendState {
  if (friend.status !== 'invited') return friend.status
  if (friend.invitationExpiresAt === null) return 'unlinked'
  return Date.parse(friend.invitationExpiresAt) > now ? 'invited' : 'expired'
}

/**
 * The code of a link that still works, or null: a joined friend may have
 * one too, waiting for a new Google account.
 */
export function workingCode(friend: Friend, now = Date.now()): string | null {
  const { invitationCode, invitationExpiresAt } = friend
  if (invitationCode === null || invitationExpiresAt === null) return null
  return Date.parse(invitationExpiresAt) > now ? invitationCode : null
}

/** The friends waiting for the owner's approval (the dot on "Friends"). */
export function waitingCount(friends: readonly Friend[]): number {
  return friends.filter(friend => friend.status === 'waiting').length
}

/**
 * The friends in the page's order: those waiting for approval first, since
 * they ask something of the owner, then the rest as the API gives them
 * (newest first).
 */
export function friendsInOrder(friends: readonly Friend[]): Friend[] {
  return [
    ...friends.filter(friend => friend.status === 'waiting'),
    ...friends.filter(friend => friend.status !== 'waiting'),
  ]
}

/** Each kind of sent item's icon and word, as the Library, Playlists and Versions sections name them. */
export const SENT_KINDS: Record<SentKind, { icon: string, label: string }> = {
  track: { icon: 'i-lucide-music', label: 'Track' },
  playlist: { icon: 'i-lucide-list-music', label: 'Playlist' },
  versions: { icon: 'i-lucide-layers', label: 'Versions' },
}

/** How many items each friend was sent: the friend's id → the count (the Friends page's rows). */
export function sentCounts(items: readonly FriendItem[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const item of items) counts.set(item.friendId, (counts.get(item.friendId) ?? 0) + 1)
  return counts
}

/** One track or playlist the owner sent, with every friend who has it. */
export interface SentGroup {
  kind: SentKind
  itemId: string
  title: string
  /** The sent items, one per friend, newest first (each one's id is what Unsend takes). */
  items: FriendItem[]
  /** When it was last sent to someone. */
  lastSentAt: string
}

/** What was sent, one entry per item, the one sent last first (the Friends page's Sent tab). */
export function sentByItem(items: readonly FriendItem[]): SentGroup[] {
  const groups = new Map<string, SentGroup>()
  const newestFirst = [...items].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))
  for (const item of newestFirst) {
    const group = groups.get(item.itemId)
    if (group) group.items.push(item)
    else groups.set(item.itemId, { kind: item.kind, itemId: item.itemId, title: item.title, items: [item], lastSentAt: item.sentAt })
  }
  return [...groups.values()]
}
