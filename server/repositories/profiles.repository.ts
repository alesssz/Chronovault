import type { Enums } from '~~/shared/types/database.types'
import type { DbClient } from '../utils/auth'
import { toHttpError } from '../utils/errors'

/**
 * Access to the `profiles` table: one row per user, made by the database as
 * a listener when the user is made, with the role an owner or a listener.
 * Users read their own row only and write none, so the role a request finds
 * here is the one the database gave, never one the user chose.
 */

/** What an account may do: an owner has a library, a listener only listens. */
export type AccountRole = Enums<'account_role'>

/** The signed-in user's role, or null when they have no profile (never expected: the database makes one with each user). */
export async function findRole(db: DbClient, userId: string): Promise<AccountRole | null> {
  const { data, error } = await db.from('profiles').select('role').eq('user_id', userId).maybeSingle()
  if (error) throw toHttpError(error, 'profiles.find')
  return data?.role ?? null
}
