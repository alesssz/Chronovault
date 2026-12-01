import { createError, type H3Event } from 'h3'
import { isAuthRetryableFetchError, type SupabaseClient } from '@supabase/supabase-js'
import { serverSupabaseClient } from '#supabase/server'
import type { Database } from '~~/shared/types/database.types'
import type { AccountRole } from '~~/shared/types/friend'
import { findRole } from '../repositories/profiles.repository'
import { forbidden } from './errors'

/**
 * Authentication helpers for API routes (auto-imported by Nitro in
 * `server/api/**`).
 *
 * The session lives in cookies set by `@nuxtjs/supabase` in the browser.
 * The server never uses the Supabase service key: every client below sends
 * the user's own JWT (or none, for visitors), so Postgres Row Level Security
 * decides what each request may read or write.
 *
 * A session is not enough: only an owner uses the routes that take one. A
 * listener (a friend's account, the role every new account starts with)
 * gets 403 from requireAuth, so a route added later is the owner's unless it
 * admits listeners on purpose, with requireSession; those routes are listed
 * by name in test/e2e/listener.spec.ts. RLS refuses listeners' writes
 * underneath, but not everything a route does goes through Postgres: the
 * audio storage (R2) knows nothing of Supabase's users, and signs whatever
 * the server asks.
 */

/** Supabase client typed with the generated database schema. */
export type DbClient = SupabaseClient<Database>

/** What requireAuth() gives a route. */
export interface AuthContext {
  /** The signed-in owner's id (`auth.users.id`, the JWT `sub` claim). */
  userId: string
  /** Supabase client carrying the user's token: every query goes through RLS. */
  db: DbClient
}

/** What requireSession() gives a route: any signed-in user, and their role. */
export interface SessionContext {
  /** The signed-in user's id (`auth.users.id`, the JWT `sub` claim). */
  userId: string
  /** Supabase client carrying the user's token: every query goes through RLS. */
  db: DbClient
  /** Their role; a user without a profile (never expected) is a listener: the role must be granted, never assumed. */
  role: AccountRole
}

/**
 * Returns the signed-in user, owner or listener, with their role and an
 * authenticated client; responds with 401 without a session. Only for the
 * routes made for listeners too: every other route uses requireAuth. The
 * claims are verified from the session cookie (JWT signature and expiry); the
 * role is read from the user's profile, which only the database writes.
 *
 * Not through `serverSupabaseUser`: it answers any failure with a 500 carrying the auth
 * library's message, so a cookie holding a broken or forged token, or a session revoked
 * elsewhere (its refresh refused), would be a server error rather than "sign in again".
 * Only Auth being unreachable is the server's problem (503).
 */
export async function requireSession(event: H3Event): Promise<SessionContext> {
  // A client carrying the user's token: RLS sees them as themselves.
  const db = await serverSupabaseClient<Database>(event)
  const { data, error } = await db.auth.getClaims()
  if (isAuthRetryableFetchError(error)) {
    console.error('[auth.claims]', error)
    throw createError({ statusCode: 503, statusMessage: 'Service Unavailable', message: 'Sign-in could not be checked' })
  }
  const userId = error ? undefined : data?.claims.sub
  if (!userId) {
    throw createError({ statusCode: 401, statusMessage: 'Unauthorized', message: 'Sign-in required' })
  }
  return { userId, db, role: await findRole(db, userId) ?? 'listener' }
}

/** Returns the signed-in owner and an authenticated client; 401 without a session (requireSession), 403 for a listener. */
export async function requireAuth(event: H3Event): Promise<AuthContext> {
  const { userId, db, role } = await requireSession(event)
  if (role !== 'owner') throw forbidden('Only the owner of a library can do this')
  return { userId, db }
}

/**
 * Supabase client for public endpoints (`/api/shared/*`): it carries the
 * visitor's session when there is one, otherwise it acts as the anonymous
 * role. Either way it can only reach shared items through the
 * `get_shared_*` database functions.
 */
export async function visitorClient(event: H3Event): Promise<DbClient> {
  return serverSupabaseClient<Database>(event)
}
