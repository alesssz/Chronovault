import { acceptInvitation } from '../../../services/friends.service'

/**
 * POST /api/invitations/:code/accept — the signed-in listener accepts the
 * invitation: their account is tied to the friend, waiting for the owner's
 * approval, and the code is spent.
 * Auth: a listener (401 without a session; 403 for an owner, whose account is
 * never anyone's friend).
 * 204; 400 a malformed code; 404 an unknown, expired or spent one; 409 the
 * account already belongs to another friend of the same owner.
 */
export default defineEventHandler(async (event) => {
  const { db } = await requireSession(event)
  await acceptInvitation(db, requireInvitationCode(event))
  setResponseStatus(event, 204)
  return null
})
