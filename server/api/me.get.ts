import { getAccount } from '../services/friends.service'

/**
 * GET /api/me — the signed-in account: its role, which tells the app which
 * pages to show, and, for a listener, the owners who invited it and whether
 * each approved it.
 * Auth: any signed-in user, owner or listener (401 otherwise).
 * 200 → Account
 */
export default defineEventHandler(async (event) => {
  const { db, role } = await requireSession(event)
  return getAccount(db, role)
})
