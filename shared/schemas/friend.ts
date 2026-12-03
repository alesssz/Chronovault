import { z } from 'zod'
import { safeText } from './track'

/**
 * Validation schemas of friends and invitations. Limits mirror the `friends`
 * table (supabase/migrations/…_friends.sql).
 */

/** Longest name the owner can give a friend. */
export const MAX_FRIEND_NAME = 60

/** Body of POST /api/friends and PATCH /api/friends/:id: the friend's name. */
export const friendNameSchema = z.object({
  name: safeText().trim().min(1, 'Name is required').max(MAX_FRIEND_NAME, `At most ${MAX_FRIEND_NAME} characters`),
})

/** Validated body of POST /api/friends and PATCH /api/friends/:id. */
export type FriendName = z.output<typeof friendNameSchema>

/** An invitation's code, as invite_friend makes it: 128 random bits in lowercase hex. */
export const invitationCodeSchema = z.string().regex(/^[0-9a-f]{32}$/)

/** Most friends one item is sent to at once. */
export const MAX_SEND_FRIENDS = 50

/**
 * Body of POST /api/friends/items: the friends (joined ones) to send one
 * track or one playlist to (a group of versions is a playlist).
 */
export const sendItemSchema = z.object({
  friendIds: z.array(z.uuid()).min(1, 'Choose a friend').max(MAX_SEND_FRIENDS),
  trackId: z.uuid().optional(),
  playlistId: z.uuid().optional(),
}).refine(body => (body.trackId === undefined) !== (body.playlistId === undefined), 'Send a track or a playlist')

/** Validated body of POST /api/friends/items. */
export type SendItem = z.output<typeof sendItemSchema>
