/**
 * Loading states: no page is ever blank while it waits. Before the app starts, and while a page
 * that needs its data first (the track editor) waits for it, the loading screen shows, in the
 * theme chosen; the other pages draw placeholders where their content goes, until the list's
 * first answer, then the content in the same place. Requests are held back (page.route) for as
 * long as a test needs to look.
 */
import { expect, test, type Page } from './fixtures'
import { createPlaylist, createTrack, signUp } from './helpers'

/**
 * Holds back the requests whose path matches `path` until the returned function is called; from
 * then on they go straight through. The route stays: removing it while a request waits in it
 * would have Playwright pass that request on a second time.
 */
async function holdBack(page: Page, path: RegExp): Promise<() => void> {
  let open!: () => void
  const gate = new Promise<void>((resolve) => {
    open = resolve
  })
  await page.route(url => path.test(url.pathname), async (route) => {
    await gate
    await route.continue()
  })
  return open
}

/** The loading screen's background colour, as the browser paints it. */
async function loadingBackground(page: Page): Promise<string> {
  return page.locator('#chronovault-loading').evaluate(el => getComputedStyle(el).backgroundColor)
}

test('the loading screen shows until the first page has its data, in the theme chosen', async ({ page }) => {
  await signUp(page)
  const id = await createTrack(page, 'Slow song')

  // The track editor waits for its track: the loading screen meanwhile, on the night blue.
  let release = await holdBack(page, new RegExp(`^/api/tracks/${id}$`))
  await page.goto(`/tracks/${id}/edit`)
  await expect(page.getByRole('status').getByRole('img', { name: 'Loading Chronovault' })).toBeVisible()
  expect(await loadingBackground(page)).toBe('rgb(11, 16, 36)')
  release()
  await expect(page.getByTestId('field-title')).toHaveValue('Slow song')
  await expect(page.locator('#chronovault-loading')).toHaveCount(0)

  // The light theme chosen in the app: the loading screen is light too. Written before any of the
  // page's scripts: written from the running page, the colour mode's own start-up could write its
  // preference back over it on a slow runner.
  await page.addInitScript(() => localStorage.setItem('nuxt-color-mode', 'light'))
  release = await holdBack(page, new RegExp(`^/api/tracks/${id}$`))
  await page.goto(`/tracks/${id}/edit`)
  await expect(page.locator('#chronovault-loading')).toBeVisible()
  expect(await loadingBackground(page)).toBe('rgb(255, 255, 255)')
  release()
  await expect(page.locator('#chronovault-loading')).toHaveCount(0)
})

test('pages draw placeholders where their content goes, until their first answer', async ({ page }) => {
  await signUp(page)
  await createPlaylist(page, { title: 'Slow list' })
  expect((await page.request.post('/api/friends', { data: { name: 'Marco' } })).status()).toBe(201)

  // Playlists: placeholder cards, then the card in the first one's place; no empty state meanwhile.
  let release = await holdBack(page, /^\/api\/playlists$/)
  await page.goto('/playlists')
  const grid = page.getByTestId('playlist-grid-loading')
  await expect(grid).toBeVisible()
  await expect(page.getByText('No playlists yet')).toHaveCount(0)
  // The placeholders are hidden from screen readers (the status says what loads): found by tag.
  const placeholder = (await grid.locator('li').first().boundingBox())!
  release()
  const card = page.getByTestId('playlist-card')
  await expect(card).toBeVisible()
  await expect(grid).toHaveCount(0)
  const box = (await card.boundingBox())!
  expect(Math.abs(box.x - placeholder.x)).toBeLessThanOrEqual(1)
  expect(Math.abs(box.y - placeholder.y)).toBeLessThanOrEqual(1)

  // Friends: the tabs' place and the rows in their card, then the list where the rows were.
  release = await holdBack(page, /^\/api\/friends$/)
  await page.goto('/friends')
  const rows = page.getByTestId('skeleton-rows')
  await expect(rows).toBeVisible()
  const rowsTop = (await rows.boundingBox())!.y
  release()
  const list = page.getByRole('list', { name: 'Friends' })
  await expect(list).toBeVisible()
  expect(Math.abs((await list.boundingBox())!.y - rowsTop)).toBeLessThanOrEqual(2)

  // Statistics: the dashboard's shape, then the numbers.
  release = await holdBack(page, /^\/api\/analytics/)
  await page.goto('/stats')
  await expect(page.getByTestId('stats-loading')).toBeVisible()
  release()
  await expect(page.getByTestId('stats-plays')).toBeVisible()
  await expect(page.getByTestId('stats-loading')).toHaveCount(0)

  // Profile: no "Nothing uploaded yet" before the library has answered.
  release = await holdBack(page, /^\/api\/me\/library$/)
  await page.goto('/profile')
  await expect(page.getByTestId('skeleton-rows')).toBeVisible()
  await expect(page.getByText('Nothing uploaded yet.')).toHaveCount(0)
  release()
  await expect(page.getByText('Nothing uploaded yet.')).toBeVisible()
  await expect(page.getByTestId('profile-stats')).toContainText('0 tracks')

  // Versions: placeholders, then the empty state.
  release = await holdBack(page, /^\/api\/playlists$/)
  await page.goto('/versions')
  await expect(page.getByTestId('playlist-grid-loading')).toBeVisible()
  release()
  await expect(page.getByTestId('versions-empty')).toBeVisible()
})

test('Shared with me draws a sender and their rows until the first answer, and only then', async ({ page }) => {
  await signUp(page, { listener: true })
  let release = await holdBack(page, /^\/api\/shared-with-me$/)
  await page.goto('/shared')
  await expect(page.getByTestId('skeleton-rows')).toBeVisible()
  await expect(page.getByTestId('shared-empty')).toHaveCount(0)
  release()
  await expect(page.getByTestId('shared-empty')).toBeVisible()
  await expect(page.getByTestId('skeleton-rows')).toHaveCount(0)

  // The app back on screen reads the list again: the empty state stays while it does.
  release = await holdBack(page, /^\/api\/shared-with-me$/)
  const reread = page.waitForRequest(request => new URL(request.url()).pathname === '/api/shared-with-me')
  await page.evaluate(() => {
    const show = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    show('hidden')
    show('visible')
  })
  await reread
  await expect(page.getByTestId('shared-empty')).toBeVisible()
  await expect(page.getByTestId('skeleton-rows')).toHaveCount(0)
  release()
})
