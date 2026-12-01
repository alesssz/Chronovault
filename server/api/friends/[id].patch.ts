import { friendNameSchema } from '~~/shared/schemas/friend'
import { renameFriend } from '../../services/friends.service'

/**
 * PATCH /api/friends/:id — renames one of the owner's friends.
 * Auth: an owner (401 / 403 otherwise).
 * Body: { name } (friendNameSchema). 200 → Friend; 400 invalid name or id;
 * 404 unknown, or another owner's.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  const id = requireUuidParam(event)
  const { name } = await readValidated(event, friendNameSchema)
  return renameFriend(db, id, name)
})
