import type { Account, AccountRole } from '~~/shared/types/friend'

/** A listener's home: what friends sent them. */
export const LISTENER_HOME = '/shared'

/** The profile, every account's own. */
export const PROFILE = '/profile'

/**
 * Pages any account may open, whatever its role: the sign-in flow, an
 * invitation, the public share pages, and the player's log (a temporary
 * diagnostic: a friend's phone is where playback may go wrong).
 */
const OPEN_TO_ALL = /^\/(?:login|confirm|reset-password|invite|t|p|player-log)(?:\/|$)/

/**
 * Where an account with this role goes instead of `path`, or null to stay.
 * A listener has none of the owner's pages (they would answer 403): each
 * leads to Shared with me, `/` included, so the installed app opens there;
 * their own profile stays theirs.
 * An owner sent to Shared with me (an old link) goes to the library.
 */
export function redirectForRole(role: AccountRole, path: string): string | null {
  if (OPEN_TO_ALL.test(path) || path === PROFILE) return null
  if (role === 'listener') return path === LISTENER_HOME ? null : LISTENER_HOME
  return path === LISTENER_HOME ? '/' : null
}

/**
 * What a listener's Shared with me says while nothing is shared yet:
 * - `waiting`: they accepted invitations, and no owner approved them yet;
 * - `empty`: an owner approved them, or no invitation reached them (a
 *   stranger who signed in with Google).
 */
export function listenerStatus(account: Account): 'waiting' | 'empty' {
  const { friendships } = account
  return friendships.length > 0 && friendships.every(friendship => !friendship.approved) ? 'waiting' : 'empty'
}
