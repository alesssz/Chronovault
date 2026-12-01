/**
 * requireAuth and requireSession (server/utils/auth.ts): a verified session gives its user, to
 * requireAuth when they are an owner (a listener, or a user without a profile, is a 403), to
 * requireSession with their role whatever it is; no session, a token that cannot be verified
 * or a refresh Auth refused are a 401 that reveals nothing; only Auth being unreachable is a 503.
 */
import { AuthInvalidJwtError, AuthRetryableFetchError, AuthSessionMissingError, type AuthError } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { requireAuth, requireSession } from '~~/server/utils/auth'

/** What the mocked client's getClaims() answers next. */
let claimsResult: { data: { claims: { sub: string } } | null, error: AuthError | null }
/** What reading the user's profile answers next. */
let profileResult: { data: { role: string } | null, error: { code: string, message: string } | null }
/** The user id the profile was read for. */
let profileUserId: unknown

vi.mock('#supabase/server', () => ({
  serverSupabaseClient: async () => ({
    auth: { getClaims: async () => claimsResult },
    from: () => ({
      select: () => ({
        eq: (_column: string, value: unknown) => {
          profileUserId = value
          return { maybeSingle: async () => profileResult }
        },
      }),
    }),
  }),
}))

const event = {} as H3Event

/** The error requireAuth throws (it must throw). */
async function failure(): Promise<{ statusCode: number, message: string }> {
  return requireAuth(event).then(() => expect.fail('requireAuth resolved'), error => error)
}

describe('requireAuth', () => {
  beforeEach(() => {
    profileResult = { data: { role: 'owner' }, error: null }
  })
  afterEach(() => vi.restoreAllMocks())

  it('gives the user of a verified session, an owner', async () => {
    claimsResult = { data: { claims: { sub: 'user-1' } }, error: null }
    expect((await requireAuth(event)).userId).toBe('user-1')
    expect(profileUserId).toBe('user-1')
  })

  it('answers 403 to a listener', async () => {
    claimsResult = { data: { claims: { sub: 'user-1' } }, error: null }
    profileResult = { data: { role: 'listener' }, error: null }
    expect(await failure()).toMatchObject({ statusCode: 403, message: 'Only the owner of a library can do this' })
  })

  it('answers 403 to a user without a profile: the role is never assumed', async () => {
    claimsResult = { data: { claims: { sub: 'user-1' } }, error: null }
    profileResult = { data: null, error: null }
    expect(await failure()).toMatchObject({ statusCode: 403 })
  })

  it('answers 500 when the profile cannot be read, logged on the server', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    claimsResult = { data: { claims: { sub: 'user-1' } }, error: null }
    profileResult = { data: null, error: { code: 'XX000', message: 'connection lost' } }
    expect(await failure()).toMatchObject({ statusCode: 500, message: 'Internal error' })
    expect(log).toHaveBeenCalledWith('[profiles.find]', profileResult.error)
  })

  it('answers 401 without a session', async () => {
    claimsResult = { data: null, error: new AuthSessionMissingError() }
    expect(await failure()).toMatchObject({ statusCode: 401, message: 'Sign-in required' })
  })

  it('answers 401, not 500, for a token that cannot be verified, without its message', async () => {
    claimsResult = { data: null, error: new AuthInvalidJwtError('Invalid JWT structure') }
    const error = await failure()
    expect(error).toMatchObject({ statusCode: 401, message: 'Sign-in required' })
    expect(JSON.stringify(error)).not.toContain('JWT')
  })

  it('answers 503 when Auth cannot be reached, logged on the server', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    claimsResult = { data: null, error: new AuthRetryableFetchError('fetch failed', 0) }
    expect(await failure()).toMatchObject({ statusCode: 503, message: 'Sign-in could not be checked' })
    expect(log).toHaveBeenCalledWith('[auth.claims]', claimsResult.error)
  })
})

describe('requireSession', () => {
  beforeEach(() => {
    claimsResult = { data: { claims: { sub: 'user-1' } }, error: null }
  })

  it('gives an owner with their role', async () => {
    profileResult = { data: { role: 'owner' }, error: null }
    expect(await requireSession(event)).toMatchObject({ userId: 'user-1', role: 'owner' })
  })

  it('gives a listener too, with their role', async () => {
    profileResult = { data: { role: 'listener' }, error: null }
    expect(await requireSession(event)).toMatchObject({ userId: 'user-1', role: 'listener' })
  })

  it('counts a user without a profile as a listener', async () => {
    profileResult = { data: null, error: null }
    expect((await requireSession(event)).role).toBe('listener')
  })

  it('answers 401 without a session', async () => {
    claimsResult = { data: null, error: new AuthSessionMissingError() }
    await expect(requireSession(event)).rejects.toMatchObject({ statusCode: 401 })
  })
})
