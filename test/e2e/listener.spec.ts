/**
 * End-to-end, a listener's session: every route that takes a session answers 403, found by
 * listing the files of `server/api`, so a route added later without the check fails here; only
 * the routes made for visitors and those made for listeners, listed by name, are left out. The
 * two routes that sign uploads to the audio storage are also tried with a valid request: R2 knows
 * nothing of Supabase's users, so the server's check is the only one in front of it.
 *
 * Then an invitation through the API, from the owner's link to the approval, with the accounts
 * that must not get in: a second one on the same link, and an owner.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type APIRequestContext, type Browser, type BrowserContext } from './fixtures'
import { signUp } from './helpers'

const API_DIR = 'server/api'

/**
 * The routes without a session, made for anyone (visitors of share pages, cast devices, the
 * cron): a listener may call them like anyone. Everything under `shared/` is too.
 */
const PUBLIC_ROUTES = ['health.get.ts', 'invitations/[code].get.ts', 'keepalive.get.ts', 'plays.post.ts', 'stream.ts']

/**
 * The routes that admit a listener's session (requireSession), each answering a listener as
 * below, with made-up ids: everything else that takes a session is the owner's.
 */
const LISTENER_ROUTES: Record<string, number> = {
  'me.get.ts': 200,
  // What was sent to them: nothing yet.
  'shared-with-me.get.ts': 200,
  // A made-up id is not a code: refused before the database.
  'invitations/[code]/accept.post.ts': 400,
}

/** One route of `server/api`, as a request: its method and an address with made-up ids. */
interface Route {
  file: string
  method: string
  path: string
}

/** Every route file that takes a session, as Nitro maps it (`[id]` a parameter, `.get` the method, `index` the folder). */
function sessionRoutes(): Route[] {
  const files = readdirSync(API_DIR, { recursive: true, encoding: 'utf8' })
    .map(file => file.split('\\').join('/'))
    .filter(file => file.endsWith('.ts'))
  return files
    .filter(file => !file.startsWith('shared/') && !PUBLIC_ROUTES.includes(file))
    .map((file) => {
      const match = /^(.*?)\.(get|post|put|patch|delete)\.ts$/.exec(file)
      // A route answering every method would need a check per method: it has to be public, listed above.
      if (!match) throw new Error(`${file} answers every method: list it in PUBLIC_ROUTES or name its method`)
      const route = match[1]!.replace(/(^|\/)index$/, '').replace(/\[[^\]]+\]/g, () => randomUUID())
      return { file, method: match[2]!.toUpperCase(), path: `/api/${route}`.replace(/\/$/, '') }
    })
}

test.describe('a listener', () => {
  test('gets 403 from every route that takes a session, uploads included', async ({ page }) => {
    await signUp(page, { listener: true })

    // The public list stays true to the files, and the sweep finds what it should.
    for (const file of [...PUBLIC_ROUTES, ...Object.keys(LISTENER_ROUTES)]) expect(existsSync(join(API_DIR, file)), `${file} exists`).toBe(true)
    const routes = sessionRoutes()
    expect(routes.length).toBeGreaterThan(25)

    const answers: string[] = []
    for (const { file, method, path } of routes) {
      const response = await page.request.fetch(path, { method, data: method === 'GET' ? undefined : {} })
      answers.push(`${method} ${file} → ${response.status()}`)
    }
    // What each route should have answered: 403, but for the listeners' own.
    const expected = routes.map(({ file, method }) => `${method} ${file} → ${LISTENER_ROUTES[file] ?? 403}`)
    expect(answers).toEqual(expected)

    // The audio storage's upload addresses, asked for with requests an owner's would pass.
    const file = { extension: 'flac', mimeType: 'audio/flac', sizeBytes: 1000 }
    const upload = await page.request.post('/api/tracks/upload-url', { data: { trackId: randomUUID(), ...file } })
    expect(upload.status()).toBe(403)
    expect(await upload.json()).not.toHaveProperty('uploadUrl')
    const replace = await page.request.post(`/api/tracks/${randomUUID()}/audio/upload-url`, { data: file })
    expect(replace.status()).toBe(403)
    expect(await replace.json()).not.toHaveProperty('uploadUrl')

    // The share pages' routes stay open to them, as to anyone.
    expect((await page.request.get('/api/health')).status()).toBe(200)
  })

  test('an owner, for contrast, gets the upload address', async ({ page }) => {
    await signUp(page)
    const upload = await page.request.post('/api/tracks/upload-url', {
      data: { trackId: randomUUID(), extension: 'flac', mimeType: 'audio/flac', sizeBytes: 1000 },
    })
    expect(upload.status()).toBe(200)
    expect(await upload.json()).toHaveProperty('uploadUrl')
  })
})

test.describe('an invitation', () => {
  /** The contexts a test opened, closed after it. */
  let opened: BrowserContext[] = []
  test.afterEach(async () => {
    await Promise.all(opened.map(context => context.close()))
    opened = []
  })

  /** A context of its own (another person's browser), closed after the test. */
  async function newContext(browser: Browser): Promise<BrowserContext> {
    const context = await browser.newContext()
    opened.push(context)
    return context
  }

  /** A listener signed up in a context of their own: their requests carry their session. */
  async function listener(browser: Browser): Promise<{ request: APIRequestContext, email: string }> {
    const page = await (await newContext(browser)).newPage()
    const email = await signUp(page, { listener: true })
    return { request: page.request, email }
  }

  test('ties one listener to the friend, who waits until the owner approves', async ({ page, browser }) => {
    await signUp(page)
    const invited = await page.request.post('/api/friends', { data: { name: ' Marco ' } })
    expect(invited.status()).toBe(201)
    const friend = await invited.json()
    expect(friend).toMatchObject({ name: 'Marco', status: 'invited', accountEmail: null })
    const code = friend.invitationCode
    expect(code).toMatch(/^[0-9a-f]{32}$/)
    // The owner can copy the link again until it is accepted.
    expect(await (await page.request.get('/api/friends')).json()).toEqual([friend])

    // The friend's page before sign-in, as a visitor.
    const visitor = await newContext(browser)
    const shown = await visitor.request.get(`/api/invitations/${code}`)
    expect(await shown.json()).toMatchObject({ name: 'Marco', owner: { name: expect.any(String) } })
    expect((await visitor.request.post(`/api/invitations/${code}/accept`)).status()).toBe(401)

    // The owner cannot accept their own link.
    expect((await page.request.post(`/api/invitations/${code}/accept`)).status()).toBe(403)

    const marco = await listener(browser)
    expect((await marco.request.post(`/api/invitations/${code}/accept`)).status()).toBe(204)
    expect(await (await marco.request.get('/api/me')).json()).toMatchObject({ role: 'listener', friendships: [{ name: 'Marco', approved: false }] })

    // A second account on the same link gets nothing.
    const other = await listener(browser)
    const refused = await other.request.post(`/api/invitations/${code}/accept`)
    expect(refused.status()).toBe(404)
    expect(await other.request.get(`/api/invitations/${code}`).then(r => r.status())).toBe(404)
    expect(await (await other.request.get('/api/me')).json()).toMatchObject({ role: 'listener', friendships: [] })

    // The owner sees whose account waits, and approves it.
    const [waiting] = await (await page.request.get('/api/friends')).json()
    expect(waiting).toMatchObject({ id: friend.id, status: 'waiting', accountEmail: marco.email, invitationCode: null, invitationExpiresAt: null })
    const approved = await page.request.post(`/api/friends/${friend.id}/approve`)
    expect(await approved.json()).toMatchObject({ status: 'joined', accountEmail: marco.email })
    expect(await (await marco.request.get('/api/me')).json()).toMatchObject({ role: 'listener', friendships: [{ name: 'Marco', approved: true }] })
    expect(await (await page.request.get('/api/me')).json()).toMatchObject({ role: 'owner', friendships: [] })

    // The listener still reaches none of the owner's routes.
    expect((await marco.request.get('/api/friends')).status()).toBe(403)
  })

  test('refused, the account is left with nothing and the friend needs a new link', async ({ page, browser }) => {
    await signUp(page)
    const friend = await (await page.request.post('/api/friends', { data: { name: 'Anna' } })).json()
    const stranger = await listener(browser)
    expect((await stranger.request.post(`/api/invitations/${friend.invitationCode}/accept`)).status()).toBe(204)

    const refused = await page.request.post(`/api/friends/${friend.id}/refuse`)
    expect(await refused.json()).toMatchObject({ status: 'invited', accountEmail: null, invitationCode: null, invitationExpiresAt: null })
    expect(await (await stranger.request.get('/api/me')).json()).toMatchObject({ role: 'listener', friendships: [] })

    const renewed = await (await page.request.post(`/api/friends/${friend.id}/invitation`)).json()
    expect(renewed.invitationCode).toMatch(/^[0-9a-f]{32}$/)
    expect(renewed.invitationCode).not.toBe(friend.invitationCode)
    expect(renewed.invitationExpiresAt).not.toBeNull()
    expect(await (await stranger.request.get(`/api/invitations/${renewed.invitationCode}`)).json()).toMatchObject({ name: 'Anna' })
  })
})
