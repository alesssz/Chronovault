import { refuseFriend } from '../../../services/friends.service'

/**
 * POST /api/friends/:id/refuse — refuses the account waiting for approval
 * (not the one the owner expected): it is untied and left with nothing, and
 * the friend needs a new link.
 * Auth: an owner (401 / 403 otherwise).
 * 200 → Friend; 400 invalid id; 404 unknown, or another owner's; 409 nobody
 * waits for approval (not accepted yet, or already approved).
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  return refuseFriend(db, requireUuidParam(event))
})
