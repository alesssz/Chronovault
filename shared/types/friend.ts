/**
 * Accounts, friends and invitations, shared by client and server (camelCase).
 * Rows are converted by server/mappers/friend.ts.
 *
 *   Account    → who is signed in: an owner, or a listener and their friendships
 *   Friend     → the owner's Friends page
 *   Invitation → the invitation page /invite/:code (anyone with the link)
 */

/**
 * What an account may do (also the Postgres enum `account_role`):
 * - `owner`: has a library, and the routes that take a session;
 * - `listener`: a friend's account, the role every new account starts with:
 *   it receives what owners send it, and writes nothing.
 */
export type AccountRole = 'owner' | 'listener'

/**
 * Where a friend is with their invitation, as the owner sees it:
 * - `invited`: no account yet (the link may have expired: `invitationExpiresAt`);
 * - `waiting`: an account accepted the link, and waits for the owner's approval;
 * - `joined`: the owner approved that account.
 */
export type FriendStatus = 'invited' | 'waiting' | 'joined'

/** One of the owner's friends. */
export interface Friend {
  /** Row id (uuid). */
  id: string
  /** The name the owner gave them, also shown to them on the invitation page. */
  name: string
  status: FriendStatus
  /** The address of the account that accepted (`waiting` and `joined`), for the owner to recognise; null while invited. */
  accountEmail: string | null
  /** The code of the link waiting to be accepted, to copy again (the invitation page is `/invite/<code>`); null when there is none. */
  invitationCode: string | null
  /** When that link stops working (ISO 8601); null with the code. In the past: expired. */
  invitationExpiresAt: string | null
  /** When the owner invited them (ISO 8601). */
  createdAt: string
}

/** What the invitation page shows before sign-in. */
export interface Invitation {
  /** The name the owner gave the friend. */
  name: string
}

/** A listener's place with an owner who invited them. */
export interface Friendship {
  /** The name that owner gave them. */
  name: string
  /** The owner approved this account: it reaches what they send. */
  approved: boolean
}

/** The signed-in account (GET /api/me). */
export interface Account {
  role: AccountRole
  /** The owners who invited this account, oldest first; none for an owner. */
  friendships: Friendship[]
}
