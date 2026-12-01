import { approveFriend } from '../../../services/friends.service'

/**
 * POST /api/friends/:id/approve — approves the account that accepted the
 * friend's link: it now reaches what the owner sends the friend.
 * Auth: an owner (401 / 403 otherwise).
 * 200 → Friend; 400 invalid id; 404 unknown, or another owner's; 409 nobody
 * has accepted the link yet.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  return approveFriend(db, requireUuidParam(event))
})
