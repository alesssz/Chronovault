import { listTrackMetadata } from '../../services/tracks.service'

/**
 * GET /api/tracks/metadata — every metadata field of every track of the user,
 * description, Suno prompt, lyrics and glossary included: the metadata and glossary exports, and what
 * their imports compare a file with (pages/tracks/import.vue).
 * Auth: signed-in user (401 otherwise); only the user's own items are reachable.
 * 200 → TrackMetadata[]
 */
export default defineEventHandler(async (event) => {
  const { db, userId } = await requireAuth(event)
  return listTrackMetadata(db, userId)
})
