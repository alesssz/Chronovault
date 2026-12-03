import { listSentItems } from '../../../services/friend-items.service'

/**
 * GET /api/friends/items — everything the owner sent their friends, newest
 * first (the Friends page, Send to…).
 * Auth: an owner (401 / 403 otherwise).
 * 200 → FriendItem[]
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  return listSentItems(db)
})
