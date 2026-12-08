/**
 * Accounts, friends and invitations, shared by client and server (camelCase).
 * Rows are converted by server/mappers/friend.ts.
 *
 *   Account    → who is signed in: an owner, or a listener and their friendships
 *   Person     → a name, tagline, bio and picture, as friends see an owner
 *   Friend     → the owner's Friends page
 *   Invitation → the invitation page /invite/:code (anyone with the link)
 *   FriendItem → something the owner sent a friend
 *   SharedWithMeItem → something sent to the signed-in friend (Shared with me)
 */

import type { TrackSummary } from './track'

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

/**
 * Someone as others see them: the name they chose (or Google's, or their
 * email before the @), a tagline and a bio if they wrote them, and a
 * picture, or null for the default one (DEFAULT_AVATAR).
 */
export interface Person {
  name: string
  /** One line under the name ("Chronovault · history in music"); null for none. */
  tagline: string | null
  /** A few lines about them; null for none. */
  bio: string | null
  /** A picture they uploaded, or their Google account's; null: show the default one. */
  pictureUrl: string | null
}

/** What the invitation page shows before sign-in. */
export interface Invitation {
  /** The name the owner gave the friend. */
  name: string
  /** Who invited them. */
  owner: Person
}

/** A listener's place with an owner who invited them. */
export interface Friendship {
  /** The name that owner gave them. */
  name: string
  /** The owner approved this account: it reaches what they send. */
  approved: boolean
  /** That owner. */
  owner: Person
}

/** The signed-in account (GET /api/me). */
export interface Account extends Person {
  role: AccountRole
  /** The picture is one they uploaded (Remove photo), not Google's nor the default one. */
  ownPicture: boolean
  /** When the account was made (ISO 8601): "Member since", shown to the account alone. */
  memberSince: string | null
  /** The owners who invited this account, oldest first; none for an owner. */
  friendships: Friendship[]
}

/** What a library holds, for the profile page (GET /api/me/library). */
export interface LibrarySummary {
  tracks: number
  playlists: number
  /** Groups of versions shared for feedback. */
  groups: number
  friends: number
  /** The last tracks uploaded, newest first (at most 3). */
  latest: TrackSummary[]
}

/** What can be sent to a friend: a track, a playlist, or a group of versions (a playlist too). */
export type SentKind = 'track' | 'playlist' | 'versions'

/** Something the owner sent a friend (GET /api/friends/items). */
export interface FriendItem {
  id: string
  friendId: string
  kind: SentKind
  /** The track's or playlist's id. */
  itemId: string
  title: string
  /** When it was sent (ISO 8601). */
  sentAt: string
}

/** Something sent to the signed-in friend (GET /api/shared-with-me): what Shared with me lists. */
export interface SharedWithMeItem {
  id: string
  kind: SentKind
  /** The track's or playlist's id: its share page is /t/<id> or /p/<id>. */
  itemId: string
  title: string
  /** A track's composers; null for a playlist. */
  composers: string | null
  /** A track's length (seconds); null for a playlist. */
  durationSeconds: number | null
  /** How many tracks a playlist holds; null for a track. */
  trackCount: number | null
  /** The cover (signed), or null for the app's fallback. */
  coverUrl: string | null
  /** The friend may pass on its link: it is not private. */
  canShare: boolean
  /** When it was sent (ISO 8601). */
  sentAt: string
  /** Who sent it. */
  from: Person
}
