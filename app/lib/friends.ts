import type { Friend } from '~~/shared/types/friend'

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
