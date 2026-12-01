import { friendNameSchema } from '~~/shared/schemas/friend'
import { inviteFriend } from '../../services/friends.service'

/**
 * POST /api/friends — invites a friend: the owner names them, and gets the
 * friend with the code of the link to send, valid 7 days.
 * Auth: an owner (401 / 403 otherwise).
 * Body: { name } (friendNameSchema). 201 → Friend; 400 invalid name.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireAuth(event)
  const { name } = await readValidated(event, friendNameSchema)
  const friend = await inviteFriend(db, name)
  setResponseStatus(event, 201)
  return friend
})
