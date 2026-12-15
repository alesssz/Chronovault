/**
 * Google's own "Sign in with Google" button (Google Identity Services, GIS): Google draws it in
 * the page and, once the person picks an account in its popup, hands the page an ID token that
 * Supabase turns into a session (`signInWithIdToken`). Nothing goes through Supabase's callback,
 * so Google's screens name the app's own address instead of `<project-ref>.supabase.co`.
 *
 * A nonce ties each token to one sign-in: Google signs its SHA-256 into the token, and Supabase,
 * given the nonce itself, checks they match, so a token taken from elsewhere cannot be replayed.
 */

/** Google's script: the only one the Content Security Policy lets in from Google's host. */
export const GOOGLE_IDENTITY_SCRIPT = 'https://accounts.google.com/gsi/client'

/** Past this the script is given up for: the page offers the sign-in through Supabase instead. */
const LOAD_TIMEOUT_MS = 10_000

/** What Google hands the page once an account is picked. */
export interface GoogleCredentialResponse {
  /** The ID token (a JWT signed by Google). */
  credential: string
}

/** How Google draws its button (the options this app uses). */
export interface GoogleButtonOptions {
  type: 'standard'
  /** `outline` on a light page, `filled_black` on a dark one. */
  theme: 'outline' | 'filled_black'
  size: 'large'
  text: 'continue_with'
  shape: 'rectangular'
  logo_alignment: 'center'
  /** In pixels, 400 at most (Google's limit). */
  width: number
  /** The button's language: the app's, not the browser's. */
  locale: 'en'
}

/** The part of `google.accounts.id` this app uses. */
export interface GoogleAccountsId {
  initialize: (config: {
    client_id: string
    callback: (response: GoogleCredentialResponse) => void
    /** The nonce's SHA-256, which Google signs into the token. */
    nonce: string
    ux_mode: 'popup'
    auto_select: boolean
  }) => void
  renderButton: (parent: HTMLElement, options: GoogleButtonOptions) => void
}

declare global {
  interface Window {
    google?: { accounts?: { id?: GoogleAccountsId } }
  }
}

/** The script on its way or loaded: added to the page once. */
let loading: Promise<GoogleAccountsId> | null = null

/**
 * Loads Google's script once and resolves with `google.accounts.id`. Rejects when it cannot load
 * (blocked, offline) or takes too long; the next call tries again.
 */
export function loadGoogleIdentity(timeoutMs = LOAD_TIMEOUT_MS): Promise<GoogleAccountsId> {
  loading ??= new Promise<GoogleAccountsId>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = GOOGLE_IDENTITY_SCRIPT
    script.async = true
    const timer = setTimeout(() => fail('Google sign-in took too long to load'), timeoutMs)
    function fail(message: string) {
      clearTimeout(timer)
      script.remove()
      loading = null
      reject(new Error(message))
    }
    script.addEventListener('load', () => {
      clearTimeout(timer)
      const id = window.google?.accounts?.id
      if (id) resolve(id)
      else fail('Google sign-in did not start')
    })
    script.addEventListener('error', () => fail('Google sign-in could not load'))
    document.head.append(script)
  })
  return loading
}

/** A nonce for one sign-in: `raw` for Supabase, `hashed` (its SHA-256, in hex) for Google. */
export async function createNonce(): Promise<{ raw: string, hashed: string }> {
  const raw = toHex(crypto.getRandomValues(new Uint8Array(32)))
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  return { raw, hashed: toHex(new Uint8Array(digest)) }
}

/** Bytes as lowercase hex. */
function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * The app runs from an iPhone's or iPad's home screen, where a popup opens outside the app and
 * may never hand the token back to it: the sign-in goes through Supabase there.
 * `navigator.standalone` exists on Apple's browsers only.
 */
export function isAppleHomeScreenApp(nav: Navigator & { standalone?: boolean } = navigator): boolean {
  return nav.standalone === true
}
