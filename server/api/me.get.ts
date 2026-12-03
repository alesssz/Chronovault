import { getAccount } from '../services/profiles.service'

/**
 * GET /api/me — the signed-in account: its role, which tells the app which
 * pages to show, its name and picture, and, for a listener, the owners who
 * invited it (with their name and picture) and whether each approved it.
 * Auth: any signed-in user, owner or listener (401 otherwise).
 * 200 → Account
 */
export default defineEventHandler(async (event) => {
  const { db, role } = await requireSession(event)
  return getAccount(db, role)
})
