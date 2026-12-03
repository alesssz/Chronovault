import { unsendItem } from '../../../services/friend-items.service'

/**
 * DELETE /api/friends/items/:id — unsends one item: the friend no longer
 * reaches it (its share page answers 404 again if it is private).
 * Auth: an owner (401 / 403 otherwise).
 * 204; 404 an item that is not the owner's.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  await unsendItem(db, requireUuidParam(event))
  setResponseStatus(event, 204)
  return null
})
