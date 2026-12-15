/**
 * "Continue with Google" (GoogleSignIn.vue, on the sign-in page and on an invitation): shown only
 * where the provider is set up (runtimeConfig.public.googleSignIn). With the client id, Google's
 * own button, its token turned into a session with the nonce whose hash Google got; without it,
 * from an iPhone's home screen or when Google's script fails, the round trip through Supabase,
 * back through /confirm. Google's script is a fake here: its real screens cannot run in a test.
 */
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import type { VueWrapper } from '@vue/test-utils'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import GoogleSignIn from '~/components/GoogleSignIn.vue'
import LoginPage from '~/pages/login.vue'
import type { GoogleAccountsId, GoogleCredentialResponse } from '~/lib/google-identity'

const { signInWithOAuth, signInWithIdToken, loadGoogleIdentity, savedPath } = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(),
  signInWithIdToken: vi.fn(),
  loadGoogleIdentity: vi.fn(),
  savedPath: { value: null as string | null },
}))

mockNuxtImport('useSupabaseClient', () => () => ({ auth: { signInWithOAuth, signInWithIdToken } }))
mockNuxtImport('useSupabaseUser', () => () => ref(null))
mockNuxtImport('useSupabaseCookieRedirect', () => () => ({
  // The saved page, as the cookie would hold it.
  path: {
    get value() {
      return savedPath.value
    },
    set value(path: string | null) {
      savedPath.value = path
    },
  },
  pluck: () => null,
}))
vi.mock('~/lib/google-identity', async original => ({
  ...await original<typeof import('~/lib/google-identity')>(),
  loadGoogleIdentity,
}))

/**
 * Google's script, faked: initialize keeps the settings, renderButton draws a plain button whose
 * click hands the callback a token, as Google's popup would once an account is picked.
 */
function fakeGoogle() {
  const settings: { nonce?: string, callback?: (response: GoogleCredentialResponse) => void }[] = []
  const id: GoogleAccountsId = {
    initialize: (config) => {
      settings.push(config)
    },
    renderButton: (parent) => {
      const button = document.createElement('button')
      button.textContent = 'Google: Continue with Google'
      button.addEventListener('click', () => settings.at(-1)!.callback!({ credential: 'id-token' }))
      parent.append(button)
    },
  }
  loadGoogleIdentity.mockResolvedValue(id)
  return settings
}

/** The button with this text, if any. */
function button(wrapper: VueWrapper, name: string) {
  return wrapper.findAll('button').find(b => b.text().includes(name))
}

/** Google's button, once the script's fake has loaded and the nonce is hashed (a slow runner takes a while). */
async function googleButton(wrapper: VueWrapper) {
  await vi.waitFor(() => expect(button(wrapper, 'Google: Continue with Google')).toBeDefined())
  return button(wrapper, 'Google: Continue with Google')!
}

/** The round trip's button, once offered: not the busy stand-in shown while Google's script loads. */
async function roundTripButton(wrapper: VueWrapper) {
  await vi.waitFor(() => expect(button(wrapper, 'Continue with Google')?.attributes('disabled')).toBeUndefined())
  return button(wrapper, 'Continue with Google')!
}

beforeEach(() => {
  signInWithOAuth.mockResolvedValue({ data: {}, error: null })
  signInWithIdToken.mockResolvedValue({ data: {}, error: null })
})

afterEach(() => {
  const config = useRuntimeConfig().public
  config.googleSignIn = false
  config.googleClientId = ''
  savedPath.value = null
  vi.resetAllMocks()
})

describe('the sign-in page', () => {
  it('shows no Google sign-in where Google is not set up', async () => {
    const wrapper = await mountSuspended(LoginPage)
    expect(button(wrapper, 'Sign in')).toBeDefined()
    expect(button(wrapper, 'Continue with Google')).toBeUndefined()
  })

  it('shows Google\'s own button where the client id is set', async () => {
    const config = useRuntimeConfig().public
    config.googleSignIn = true
    config.googleClientId = 'client.apps.googleusercontent.com'
    fakeGoogle()
    const wrapper = await mountSuspended(LoginPage)
    await googleButton(wrapper)
  })
})

describe('Google\'s own button', () => {
  beforeEach(() => {
    const config = useRuntimeConfig().public
    config.googleSignIn = true
    config.googleClientId = 'client.apps.googleusercontent.com'
  })

  it('turns Google\'s token into a session with the nonce whose hash Google got', async () => {
    const settings = fakeGoogle()
    const wrapper = await mountSuspended(GoogleSignIn)

    await (await googleButton(wrapper)).trigger('click')

    await vi.waitFor(() => expect(signInWithIdToken).toHaveBeenCalledTimes(1))
    const { provider, token, nonce } = signInWithIdToken.mock.calls[0]![0] as { provider: string, token: string, nonce: string }
    expect({ provider, token }).toEqual({ provider: 'google', token: 'id-token' })
    expect(settings[0]!.nonce).toBe(createHash('sha256').update(nonce).digest('hex'))
    expect(signInWithOAuth).not.toHaveBeenCalled()
  })

  it('after a refused sign-in, draws the button again with a new nonce', async () => {
    const settings = fakeGoogle()
    signInWithIdToken.mockResolvedValue({ data: {}, error: { message: 'Database error saving new user', code: 'unexpected_failure' } })
    const wrapper = await mountSuspended(GoogleSignIn)

    await (await googleButton(wrapper)).trigger('click')

    await vi.waitFor(() => expect(settings).toHaveLength(2))
    expect(settings[1]!.nonce).not.toBe(settings[0]!.nonce)
  })

  it('goes through Supabase instead when Google\'s script does not load', async () => {
    loadGoogleIdentity.mockRejectedValue(new Error('Google sign-in could not load'))
    const wrapper = await mountSuspended(GoogleSignIn, { props: { returnTo: '/invite/abc' } })

    await (await roundTripButton(wrapper)).trigger('click')
    await vi.waitFor(() => expect(signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${window.location.origin}/confirm` } }))
  })

  it('goes through Supabase from an iPhone\'s home screen, where popups do not come back', async () => {
    fakeGoogle()
    Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })
    try {
      const wrapper = await mountSuspended(GoogleSignIn)
      await roundTripButton(wrapper)
      expect(loadGoogleIdentity).not.toHaveBeenCalled()
    }
    finally {
      Reflect.deleteProperty(navigator, 'standalone')
    }
  })
})

describe('the round trip through Supabase (no client id)', () => {
  beforeEach(() => {
    useRuntimeConfig().public.googleSignIn = true
  })

  it('leaves for Google and comes back to /confirm', async () => {
    const wrapper = await mountSuspended(GoogleSignIn)
    await (await roundTripButton(wrapper)).trigger('click')

    await vi.waitFor(() => expect(signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${window.location.origin}/confirm` } }))
    expect(loadGoogleIdentity).not.toHaveBeenCalled()
  })

  it('from an invitation, saves it as the page to come back to, and says whose address Google will name', async () => {
    const wrapper = await mountSuspended(GoogleSignIn, { props: { returnTo: '/invite/abc', nameHost: true } })
    expect(wrapper.text()).toContain('Google will say you are continuing to 127.0.0.1:54321')

    await (await roundTripButton(wrapper)).trigger('click')
    await vi.waitFor(() => expect(signInWithOAuth).toHaveBeenCalled())
    expect(savedPath.value).toBe('/invite/abc')
  })
})
