import { profileUpdateSchema } from '~~/shared/schemas/profile'
import { updateProfile } from '../services/profiles.service'

/**
 * PATCH /api/me — the owner changes what friends see of them: the name, the
 * tagline and the bio (empty: none), and the picture (uploaded first to the
 * avatars bucket; null removes it, back to Google's or the initials). The
 * picture replaced is deleted.
 * Auth: an owner (401 / 403 otherwise: a listener's name is the one each
 * owner gives them).
 * Body: { name?, tagline?, bio?, picturePath? } (profileUpdateSchema). 200 →
 * Account; 400 an invalid text, or a picture that is not the owner's.
 */
export default defineEventHandler(async (event) => {
  const { db, userId } = await requireAuth(event)
  return updateProfile(db, userId, await readValidated(event, profileUpdateSchema))
})
