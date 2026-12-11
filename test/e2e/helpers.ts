/**
 * End-to-end helpers: WAV files generated on the fly, a tiny cover image, throwaway accounts and
 * the emails Auth sends them, tracks (uploaded through the page when the upload is under test, otherwise made straight
 * through the API, as many as needed), playlists, and waiting for a save to really reach the server.
 */
import { randomBytes, randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import type { APIRequestContext, Browser, Locator, Page } from '@playwright/test'
import type { PlaylistCreateInput } from '../../shared/schemas/playlist'
import type { TrackUpdateInput } from '../../shared/schemas/track'
import type { Friend } from '../../shared/types/friend'

/** Shape of a generated WAV (defaults: 3 s, 8 kHz, mono, 16-bit). */
export interface WavOptions {
  /** Length in seconds. */
  seconds?: number
  /** Samples per second. */
  sampleRate?: number
  /** 1 mono, 2 stereo. */
  channels?: number
  /** 16 or 24 for integer PCM, 32 together with `float` for IEEE float. */
  bitsPerSample?: 16 | 24 | 32
  /** IEEE float samples (with `bitsPerSample: 32`). */
  float?: boolean
}

/** A generated WAV's length when none is asked for. */
const DEFAULT_WAV_SECONDS = 3

/** PCM WAV with a sine wave: a valid audio file with no binary fixtures. */
export function makeWav(options: WavOptions = {}): Buffer {
  const { seconds = DEFAULT_WAV_SECONDS, sampleRate = 8000, channels = 1, bitsPerSample = 16, float = false } = options
  const bytesPerSample = bitsPerSample / 8
  const frames = Math.floor(seconds * sampleRate)
  const data = Buffer.alloc(frames * channels * bytesPerSample)
  for (let i = 0; i < frames; i++) {
    // A 440 Hz sine at half volume, the same on every channel.
    const value = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5
    for (let ch = 0; ch < channels; ch++) {
      // Interleaved layout: one sample per channel in each frame.
      const offset = (i * channels + ch) * bytesPerSample
      if (float) data.writeFloatLE(value, offset)
      else data.writeIntLE(Math.round(value * (2 ** (bitsPerSample - 1) - 1)), offset, bytesPerSample)
    }
  }

  // The 44-byte RIFF/WAVE header: "fmt " and "data" chunks, little-endian.
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVE', 8)
  header.write('fmt ', 12)
  header.writeUInt32LE(16, 16) // fmt chunk size
  header.writeUInt16LE(float ? 3 : 1, 20) // 1 = PCM, 3 = IEEE float
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * channels * bytesPerSample, 28) // bytes per second
  header.writeUInt16LE(channels * bytesPerSample, 32) // block align
  header.writeUInt16LE(bitsPerSample, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)

  return Buffer.concat([header, data])
}

/** A valid 1×1 PNG, the cover the tests pick: the crop editor turns it into the stored WebP cover. */
export const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
)

/** A short unique suffix for titles and emails, so tests never collide. */
export function uniqueId(): string {
  // Not Math.random: CodeQL fails the pull request when it reaches an account's email.
  return `${Date.now().toString(36)}${randomBytes(2).toString('hex')}`
}

/** The password of every account the tests make. */
export const TEST_PASSWORD = 'Password-e2e-123'

/**
 * Makes an account without signing in, as Google does for a friend in production: the app has no
 * sign-up form, so through Supabase Auth's sign-up endpoint (sign-ups are open locally, and need
 * no confirmation), with the address and public key the app ships to the browser. Every new
 * account is a listener; test-owners.ts makes the run's owners, by address.
 */
export async function createAccount(page: Page, email: string): Promise<void> {
  if (!page.url().startsWith('http')) await page.goto('/login')
  await waitForHydration(page)
  const status = await page.evaluate(async ({ email, password }) => {
    // The running app's config: `window.__NUXT__` is gone once the app has started.
    const root = document.querySelector('#__nuxt') as unknown as { __vue_app__: { $nuxt: { $config: { public: { supabase: { url: string, key: string } } } } } }
    const { url, key } = root.__vue_app__.$nuxt.$config.public.supabase
    const response = await fetch(`${url}/auth/v1/signup`, {
      method: 'POST',
      headers: { 'apikey': key, 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    return response.status
  }, { email, password: TEST_PASSWORD })
  expect(status, `sign-up of ${email}`).toBe(200)
}

/**
 * A new throwaway address, at the domain test-accounts.ts deletes after the run. Confirmed as soon
 * as its account is made (test-owners.ts), except with `confirm`: a listener who confirms it from
 * the email, as a friend joining with a password does.
 */
export function testEmail({ listener = false, confirm = false }: { listener?: boolean, confirm?: boolean } = {}): string {
  const kind = confirm ? 'listener-confirm-' : listener ? 'listener-' : ''
  return `e2e-${kind}${uniqueId()}@chronovault.test`
}

/** Mailpit's API: the `[local_smtp]` port in supabase/config.toml. */
const MAILPIT = 'http://127.0.0.1:54324/api/v1'

/** The subjects of the emails Mailpit holds for `email`, newest first. */
export async function emailSubjects(request: APIRequestContext, email: string): Promise<string[]> {
  const search = await request.get(`${MAILPIT}/search`, { params: { query: `to:"${email}"` } })
  return (((await search.json()).messages ?? []) as { Subject: string }[]).map(message => message.Subject)
}

/**
 * The link in the newest email to `email` with this subject (Auth's reset and confirmation emails,
 * caught by Mailpit), polled until it has arrived: the one carrying a token, its `&amp;` back to `&`.
 */
export async function emailedLink(request: APIRequestContext, email: string, subject: string): Promise<string> {
  let id = ''
  await expect.poll(async () => {
    const search = await request.get(`${MAILPIT}/search`, { params: { query: `to:"${email}"` } })
    const messages = ((await search.json()).messages ?? []) as { ID: string, Subject: string }[]
    id = messages.find(message => message.Subject === subject)?.ID ?? ''
    return id
  }, { message: `"${subject}" reaches Mailpit` }).not.toBe('')
  const message = await (await request.get(`${MAILPIT}/message/${id}`)).json()
  const href = /href="([^"]*token_hash=[^"]*)"/.exec(message.HTML)?.[1]
  expect(href, 'a link with a token in the email').toBeTruthy()
  return href!.replaceAll('&amp;', '&')
}

/**
 * Signs up a new user and signs in: an owner, waiting for the library, or with `listener` a
 * listener, on Shared with me. Returns the address.
 */
export async function signUp(page: Page, { listener = false }: { listener?: boolean } = {}): Promise<string> {
  const email = testEmail({ listener })
  await createAccount(page, email)
  await fillSignIn(page, email, TEST_PASSWORD)
  if (listener) await expect(page.getByRole('heading', { name: 'Shared with me', exact: true })).toBeVisible()
  else await expect(page.getByRole('heading', { name: 'Your library', exact: true })).toBeVisible()
  return email
}

/** Signs in an existing user and waits for the library. */
export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await fillSignIn(page, email, password)
  await expect(page.getByRole('heading', { name: 'Your library', exact: true })).toBeVisible()
}

/** Fills and sends the sign-in form, opened unless the page is on it already. */
export async function fillSignIn(page: Page, email: string, password: string): Promise<void> {
  if (new URL(page.url(), 'http://x').pathname !== '/login') await page.goto('/login')
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.locator('input[name="password"]').fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

/**
 * Uploads a generated WAV through the upload page and waits until the track is registered: the
 * browser analyses it, turns it into a FLAC (verified bit for bit) and draws its waveform. For a
 * spec about the upload or the stored FLAC; any other spec makes its tracks with `createTrack`.
 */
export async function uploadTrack(page: Page, title: string, wav: WavOptions = {}): Promise<void> {
  await page.goto('/tracks/new')
  await page.locator('input[type="file"]').setInputFiles({
    name: `${title}.wav`,
    mimeType: 'audio/wav',
    buffer: makeWav(wav),
  })
  await expect(page.locator('[data-testid="upload-item"][data-status="done"]')).toHaveCount(1, { timeout: 30_000 })
}

/**
 * Waits until Nuxt has hydrated a server-rendered page (the public /t and /p
 * pages). Their buttons are on screen from the first byte, but a click before
 * hydration does nothing; on the dev server hydration takes seconds.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    // The Vue app on the root element; `$nuxt` is the Nuxt app it carries.
    const root = document.querySelector('#__nuxt') as { __vue_app__?: { $nuxt?: { isHydrating?: boolean } } } | null
    return root?.__vue_app__?.$nuxt?.isHydrating === false
  })
}

/** An API request to wait for: HTTP method and a pattern for the URL path. */
export interface ApiRequest {
  /** HTTP method, e.g. `POST`. */
  method: string
  /** The URL path to match, e.g. `/^\/api\/tracks$/`. */
  path: RegExp
}

/**
 * Clicks a control that saves through the API and waits for the server's
 * successful answer.
 *
 * Why not just wait for the success toast: when the same toast (e.g.
 * "Changes saved") is still on screen from an earlier save, the assertion
 * passes at once, before this request has even reached the server, and the
 * next step races the save. The response, instead, belongs to this click.
 */
export async function clickAndWaitForApi(page: Page, control: Locator, request: ApiRequest): Promise<void> {
  // Listen before clicking, so a fast response cannot be missed.
  const response = page.waitForResponse(r =>
    r.request().method() === request.method && request.path.test(new URL(r.url()).pathname))
  await control.click()
  expect((await response).ok()).toBe(true)
}

/**
 * Makes a track of the signed-in user straight through the API, as the upload page does but
 * without the page: upload address, PUT of a generated WAV, then the track. Returns its id.
 *
 * Seconds where the page takes tens: no analysis, no FLAC conversion, no waveform drawn. So the
 * track stays a WAV, without peaks (the waveform falls back to a flat shape), tags or cover; a
 * spec about any of those uploads through the page (`uploadTrack`). Requests go from the test
 * with the page's cookies (`page.request`), so the page itself can be anywhere, or nowhere yet.
 */
export async function createTrack(page: Page, title: string, wav: WavOptions = {}): Promise<string> {
  const bytes = makeWav(wav)
  // The new track's id, chosen by the client as the upload does: the file's key depends on it.
  const id = randomUUID()
  const file = { mimeType: 'audio/wav', sizeBytes: bytes.length }
  const target = await page.request.post('/api/tracks/upload-url', { data: { trackId: id, extension: 'wav', ...file } })
  expect(target.ok(), `upload address for "${title}"`).toBe(true)
  const { uploadUrl, audioPath } = await target.json() as { uploadUrl: string, audioPath: string }
  const upload = await page.request.put(uploadUrl, { data: bytes, headers: { 'content-type': file.mimeType } })
  expect(upload.ok(), `upload of "${title}"`).toBe(true)
  const created = await page.request.post('/api/tracks', {
    data: { id, title, audioPath, ...file, durationSeconds: wav.seconds ?? DEFAULT_WAV_SECONDS },
  })
  expect(created.ok(), `track "${title}"`).toBe(true)
  return id
}

/** The signed-in user's tracks, newest first, as the library reads them. */
export async function listTracks(page: Page): Promise<{ id: string, title: string, visibility: string }[]> {
  const response = await page.request.get('/api/tracks')
  expect(response.ok(), 'the library').toBe(true)
  return await response.json()
}

/** Changes a track of the signed-in user (PATCH /api/tracks/:id), as the editor's Save does. */
export async function updateTrack(page: Page, id: string, patch: TrackUpdateInput): Promise<void> {
  const response = await page.request.patch(`/api/tracks/${id}`, { data: patch })
  expect(response.ok(), `update of track ${id}`).toBe(true)
}

/** Makes a playlist, or a group of versions with `purpose: 'versions'`, of the signed-in user. Returns its id. */
export async function createPlaylist(page: Page, playlist: PlaylistCreateInput): Promise<string> {
  const response = await page.request.post('/api/playlists', { data: playlist })
  expect(response.ok(), `playlist "${playlist.title}"`).toBe(true)
  return (await response.json() as { id: string }).id
}

/**
 * Fills the signed-in user's library with `count` tracks ("Track 001", "Track 002"…, created in
 * that order, so the newest is the last number) through the API, ten at a time: hundreds take
 * seconds. Each is a 0.1-second WAV (see `createTrack`).
 */
export async function seedLibrary(page: Page, count: number): Promise<void> {
  /**
   * One track, tried up to three times: hundreds of quick uploads now and then meet a passing
   * storage error, which must not fail a test about something else.
   */
  async function create(n: number) {
    for (let tries = 1; ; tries++) {
      try {
        return await createTrack(page, `Track ${String(n).padStart(3, '0')}`, { seconds: 0.1 })
      }
      catch (err) {
        if (tries === 3) throw err
      }
    }
  }
  // In batches, in order (Track 001 first): within one, ten requests at a time.
  for (let start = 1; start <= count; start += 10) {
    await Promise.all(Array.from({ length: Math.min(10, count - start + 1) }, (_, i) => create(start + i)))
  }
}

/** The signed-in owner invites a friend through the API, as the Friends page does: the friend, with the code of their link. */
export async function inviteFriend(owner: Page, name: string): Promise<Friend> {
  const response = await owner.request.post('/api/friends', { data: { name } })
  expect(response.status(), `invitation of ${name}`).toBe(201)
  return await response.json() as Friend
}

/**
 * A friend of the signed-in owner who joined: invited, accepted by a new listener in a browser of
 * their own (a new context, closed with the test), approved. Their page, on Shared with me.
 */
export async function joinedFriend(owner: Page, browser: Browser, name: string): Promise<Page> {
  const invited = await inviteFriend(owner, name)
  const friend = await (await browser.newContext()).newPage()
  await signUp(friend, { listener: true })
  expect((await friend.request.post(`/api/invitations/${invited.invitationCode}/accept`)).status(), `${name} accepting`).toBe(204)
  expect((await owner.request.post(`/api/friends/${invited.id}/approve`)).status(), `${name} approved`).toBe(200)
  return friend
}
