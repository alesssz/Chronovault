import { getInvitation } from '../../services/friends.service'

/**
 * GET /api/invitations/:code — what the invitation page shows before
 * sign-in: the name the owner gave the friend.
 * Auth: none (public): the 128-bit code is the permission.
 * 200 → Invitation; 400 a malformed code; 404 an unknown, expired or spent
 * one (they look the same).
 */
export default defineEventHandler(async (event) => {
  const code = requireInvitationCode(event)
  return getInvitation(await visitorClient(event), code)
})
