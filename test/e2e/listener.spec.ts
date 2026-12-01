/**
 * End-to-end, a listener's session: every route that takes a session answers 403, found by
 * listing the files of `server/api`, so a route added later without the check fails here; only
 * the routes made for visitors, listed by name, are left out. The two routes that sign uploads to
 * the audio storage are also tried with a valid request: R2 knows nothing of Supabase's users,
 * so the server's check is the only one in front of it.
 */
import { randomUUID } from 'node:crypto'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from './fixtures'
import { signUp } from './helpers'

const API_DIR = 'server/api'

/**
 * The routes without a session, made for anyone (visitors of share pages, cast devices, the
 * cron): a listener may call them like anyone. Everything under `shared/` is too.
 */
const PUBLIC_ROUTES = ['health.get.ts', 'keepalive.get.ts', 'plays.post.ts', 'stream.ts']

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
    for (const file of PUBLIC_ROUTES) expect(existsSync(join(API_DIR, file)), `${file} exists`).toBe(true)
    const routes = sessionRoutes()
    expect(routes.length).toBeGreaterThan(25)

    const answers: string[] = []
    for (const { file, method, path } of routes) {
      const response = await page.request.fetch(path, { method, data: method === 'GET' ? undefined : {} })
      answers.push(`${method} ${file} → ${response.status()}`)
    }
    expect(answers.filter(answer => !answer.endsWith('→ 403'))).toEqual([])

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
