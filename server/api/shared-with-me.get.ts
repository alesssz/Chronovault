import { listSharedWithMe } from '../services/friend-items.service'

/**
 * GET /api/shared-with-me — what owners sent the signed-in account, newest
 * first: the shareable fields, signed covers and who sent each. Nothing for
 * an account no owner approved, nor for an owner.
 * Auth: any signed-in user, owner or listener (401 otherwise).
 * 200 → SharedWithMeItem[]
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireSession(event)
  return listSharedWithMe(db)
})
