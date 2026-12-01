import { renewInvitation } from '../../../services/friends.service'

/**
 * POST /api/friends/:id/invitation — a new link for a friend, valid 7 days,
 * replacing any unspent one (an expired link, a new Google account).
 * A joined friend keeps their account until the new link is accepted.
 * Auth: an owner (401 / 403 otherwise).
 * 200 → Friend; 400 invalid id; 404 unknown, or another owner's.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  return renewInvitation(db, requireUuidParam(event))
})
