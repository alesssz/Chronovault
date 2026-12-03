import type { Person } from '~~/shared/types/friend'

/**
 * Where Google serves account pictures. A Google picture is shown only from
 * there: it is the one origin the Content Security Policy lets images come
 * from besides the app and Supabase.
 */
export const GOOGLE_PICTURES = 'https://lh3.googleusercontent.com/'

/** A profile card as the database gives it (get_profile, and the owner's in get_invitation / get_friendships). */
export interface PersonParts {
  name: string
  tagline: string | null
  bio: string | null
  avatarPath: string | null
  googlePicture: string | null
}

/**
 * Profile card → Person: an uploaded picture first, then Google's, then
 * none (the app shows its default picture, DEFAULT_AVATAR). `avatarUrl` turns a stored path into its
 * public address.
 */
export function toPerson(parts: PersonParts, avatarUrl: (path: string) => string): Person {
  const google = parts.googlePicture?.startsWith(GOOGLE_PICTURES) ? parts.googlePicture : null
  return {
    name: parts.name,
    tagline: parts.tagline,
    bio: parts.bio,
    pictureUrl: parts.avatarPath ? avatarUrl(parts.avatarPath) : google,
  }
}
