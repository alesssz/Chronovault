import { sendItemSchema } from '~~/shared/schemas/friend'
import { sendItem } from '../../../services/friend-items.service'

/**
 * POST /api/friends/items — sends one track or one playlist (a group of
 * versions included) to friends who joined; one already sent stays as it
 * is. The friend finds it on Shared with me, whatever its visibility.
 * Auth: an owner (401 / 403 otherwise).
 * Body: { friendIds, trackId | playlistId } (sendItemSchema). 201 → the
 * item's FriendItem[], every friend who has it now; 400 invalid body; 404 a
 * friend or an item that is not the owner's; 409 a friend who has not joined.
 */
export default defineEventHandler(async (event) => {
  const { db, userId } = await requireAuth(event)
  const items = await sendItem(db, userId, await readValidated(event, sendItemSchema))
  setResponseStatus(event, 201)
  return items
})
