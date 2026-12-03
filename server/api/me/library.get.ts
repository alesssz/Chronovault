import { getLibrarySummary } from '../../services/profiles.service'

/**
 * GET /api/me/library — what the owner's library holds, for the profile
 * page: tracks, playlists, groups of versions and friends, counted, and the
 * last 3 tracks uploaded.
 * Auth: an owner (401 / 403 otherwise).
 * 200 → LibrarySummary
 */
export default defineEventHandler(async (event) => {
  const { db, userId } = await requireAuth(event)
  return getLibrarySummary(db, userId)
})
