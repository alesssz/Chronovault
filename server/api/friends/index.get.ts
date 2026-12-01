import { listFriends } from '../../services/friends.service'

/**
 * GET /api/friends — the owner's friends, newest first, each with where they
 * are with their invitation (invited, waiting for approval, joined).
 * Auth: an owner (401 / 403 otherwise).
 * 200 → Friend[]
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  return listFriends(db)
})
