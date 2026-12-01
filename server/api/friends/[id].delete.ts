import { removeFriend } from '../../services/friends.service'

/**
 * DELETE /api/friends/:id — removes one of the owner's friends; the account
 * that joined, if any, is left a listener with nothing.
 * Auth: an owner (401 / 403 otherwise).
 * 204; 400 invalid id; 404 unknown, or another owner's.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  await removeFriend(db, requireUuidParam(event))
  setResponseStatus(event, 204)
  return null
})
