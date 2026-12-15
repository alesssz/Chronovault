/**
 * Google's own sign-in button (app/lib/google-identity.ts): the nonce that ties a token to one
 * sign-in, and the home-screen app of an iPhone, where the sign-in goes through Supabase. Loading
 * Google's script needs a page: GoogleSignIn's tests (test/nuxt) stand in for it.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createNonce, isAppleHomeScreenApp } from '~/lib/google-identity'

describe('createNonce', () => {
  it('gives Google the SHA-256 of the nonce Supabase gets, in hex', async () => {
    const { raw, hashed } = await createNonce()
    expect(hashed).toBe(createHash('sha256').update(raw).digest('hex'))
    expect(raw).toMatch(/^[0-9a-f]{64}$/)
  })

  it('draws a new one every time', async () => {
    const [a, b] = await Promise.all([createNonce(), createNonce()])
    expect(a.raw).not.toBe(b.raw)
  })
})

describe('isAppleHomeScreenApp', () => {
  it('is true only where Apple\'s browser says the app runs from the home screen', () => {
    expect(isAppleHomeScreenApp({ standalone: true } as Navigator & { standalone: boolean })).toBe(true)
    expect(isAppleHomeScreenApp({ standalone: false } as Navigator & { standalone: boolean })).toBe(false)
    // Every other browser has no such property, installed app or not.
    expect(isAppleHomeScreenApp({} as Navigator)).toBe(false)
  })
})
