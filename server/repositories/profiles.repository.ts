import type { AccountRole } from '~~/shared/types/friend'
import { AVATARS_BUCKET } from '~~/shared/utils/storage-paths'
import type { DbClient } from '../utils/auth'
import { toHttpError } from '../utils/errors'
import { removeObjects } from './storage.repository'

/**
 * Access to the `profiles` table: one row per user, made by the database as
 * a listener when the user is made, with the role an owner or a listener.
 * Users read their own row only, and an owner writes their name, tagline,
 * bio and picture only, so the role a request finds here is the one the database gave,
 * never one the user chose. Pictures live in the public `avatars` bucket.
 */

/** The signed-in user's profile card (private.profile_card) and when the account was made (get_profile). */
export interface ProfileRow {
  name: string
  tagline: string | null
  bio: string | null
  /** An uploaded picture, in the avatars bucket. */
  avatar_path: string | null
  /** What Google sent, for a Google account. */
  google_picture: string | null
  member_since: string | null
}

/** The columns of their profile an owner changes. */
export interface ProfileChanges {
  display_name?: string
  tagline?: string | null
  bio?: string | null
  avatar_path?: string | null
}

/** The signed-in user's role, or null when they have no profile (never expected: the database makes one with each user). */
export async function findRole(db: DbClient, userId: string): Promise<AccountRole | null> {
  const { data, error } = await db.from('profiles').select('role').eq('user_id', userId).maybeSingle()
  if (error) throw toHttpError(error, 'profiles.find')
  return data?.role ?? null
}

/** The signed-in user's profile card; null without a profile (never expected). */
export async function findProfile(db: DbClient): Promise<ProfileRow | null> {
  const { data, error } = await db.rpc('get_profile').maybeSingle()
  if (error) throw toHttpError(error, 'profiles.get')
  return data
}

/** Changes the owner's own name, tagline, bio and picture (the columns given only). */
export async function updateProfile(db: DbClient, userId: string, changes: ProfileChanges): Promise<void> {
  const { error } = await db.from('profiles').update(changes).eq('user_id', userId)
  if (error) throw toHttpError(error, 'profiles.update')
}

/** The public address of an uploaded picture. */
export function avatarUrl(db: DbClient, path: string): string {
  return db.storage.from(AVATARS_BUCKET).getPublicUrl(path).data.publicUrl
}

/**
 * Deletes a picture no longer used, best effort: a file left behind costs a few kB and nothing
 * else. Through removeObjects, like every other deletion, so an unsafe key never reaches Storage.
 */
export async function removeAvatar(db: DbClient, path: string): Promise<void> {
  await removeObjects(db, AVATARS_BUCKET, [path])
}
