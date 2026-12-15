/**
 * End-to-end, moving from one track to the next by itself: the gap between the end of a track
 * and the start of the next one, and when the next track's streaming address is asked for.
 *
 * The player asks for the next track's data and address ahead, a few seconds before the end
 * (lib/player/playback.ts, `prefetch`), so at the end it starts the next one at once, in the same
 * moment, without waiting for the network: shorter gaps, and a start the browser does not refuse
 * with the screen off (some refuse a play() that comes after a network wait in the background).
 *
 * Recorded in the page, on one clock: the player's audio element is wrapped as it is created
 * (its `ended` and `playing` events), and so is `fetch` (the playback requests). What is asserted
 * is their order (no request for the next track between the end and the start), never a
 * duration, which a slow runner stretches.
 */
import { expect, test, type Page } from './fixtures'
import { createTrack, signUp } from './helpers'

/** Simulated latency of the deployed API, per request. */
const API_LATENCY_MS = 500

/** One thing that happened in the page, at `t` ms on the page's clock. */
interface Mark {
  /** What happened: a track ended, a track started playing, or a request went out. */
  kind: 'ended' | 'playing' | 'request'
  /** When, in ms on the page's clock. */
  t: number
  /** The requested URL (requests only). */
  url?: string
}

/** Wraps the audio element and fetch of every page loaded from now on, to record the marks. */
async function recordPlayback(page: Page) {
  await page.addInitScript(() => {
    // Every mark, in order (read back by the test).
    const marks: Mark[] = []
    ;(window as unknown as { __marks: Mark[] }).__marks = marks
    // The player creates its one element with `new Audio()` on first play.
    const NativeAudio = window.Audio
    window.Audio = function (src?: string) {
      const element = new NativeAudio(src)
      for (const kind of ['ended', 'playing'] as const) element.addEventListener(kind, () => marks.push({ kind, t: performance.now() }))
      return element
    } as unknown as typeof Audio
    // The API calls (the player's $fetch goes through fetch).
    const nativeFetch = window.fetch.bind(window)
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      marks.push({ kind: 'request', t: performance.now(), url })
      return nativeFetch(input, init)
    }
  })
}

/** The marks recorded so far. */
function marksOf(page: Page): Promise<Mark[]> {
  return page.evaluate(() => (window as unknown as { __marks: Mark[] }).__marks)
}

test.describe('track change', () => {
  test('the next track starts at once, its address asked for before the end', async ({ page }) => {
    test.setTimeout(120_000)
    await signUp(page)
    // Three 8-second tracks: the library shows the newest first (Step 3, 2, 1). Their ids by
    // title, to recognise the next track's requests.
    const ids: Record<string, string> = {}
    for (const title of ['Step 1', 'Step 2', 'Step 3']) ids[title] = await createTrack(page, title, { seconds: 8 })

    await recordPlayback(page)
    // The deployed app's API is far away (Vercel functions, sometimes cold): a local one answers
    // in a few ms, and would hide any wait. Each data or address request is held back 500 ms.
    await page.route(/\/api\/tracks\/[0-9a-f-]{36}(?:\/playback)?$/, async (route) => {
      await new Promise(resolve => setTimeout(resolve, API_LATENCY_MS))
      await route.continue()
    })
    await page.goto('/')
    // Play "Step 3": the queue is the library, so "Step 2" comes next.
    await page.getByTestId('track-row').filter({ hasText: 'Step 3' }).getByTestId('track-title').click()

    // Wait for the change: the first track's end, then the next one playing.
    await expect.poll(async () => {
      const marks = await marksOf(page)
      const ended = marks.find(m => m.kind === 'ended')
      return !!ended && marks.some(m => m.kind === 'playing' && m.t > ended.t)
    }, { timeout: 30_000 }).toBe(true)

    const marks = await marksOf(page)
    const ended = marks.find(m => m.kind === 'ended')!
    const started = marks.find(m => m.kind === 'playing' && m.t > ended.t)!
    // The request for the next track's address, ahead of the end or after it.
    const asked = marks.find(m => m.kind === 'request' && m.url?.includes(`/api/tracks/${ids['Step 2']}/playback`))
    // The numbers go in the test's report only: what is asserted is the order below.
    test.info().annotations.push({
      type: 'track change',
      description: `gap ${Math.round(started.t - ended.t)} ms; next address asked ${asked ? Math.round(ended.t - asked.t) : '-'} ms before the end`,
    })

    // The next track's address was asked for before the end, not after it...
    expect(asked, 'the address of the next track is asked for').toBeDefined()
    expect(asked!.t).toBeLessThan(ended.t)
    // ...so nothing about it goes to the network between the end and the start: it starts without
    // waiting for any answer. Checked on the order of events, not on a duration: a slow runner can
    // stretch the gap, never this order.
    const between = marks.filter(m => m.kind === 'request' && m.t > ended.t && m.t < started.t && m.url?.includes(ids['Step 2']!))
    expect(between, 'requests for the next track between the end and the start').toEqual([])
  })
})

test.describe('track change with the screen locked', () => {
  /** The player's log, as text (app/lib/player-log.ts): what happened, in order. */
  async function playerLog(page: Page): Promise<string> {
    return page.evaluate(() => (JSON.parse(localStorage.getItem('chronovault:player-log') ?? '[]') as { detail: string }[]).map(e => e.detail).join('\n'))
  }

  test('the next track plays from memory, and a skip downloads its file before playing it', async ({ page }) => {
    test.setTimeout(120_000)
    await signUp(page)
    // The library shows the newest first: "Lock 4", then 3, 2, 1.
    for (const title of ['Lock 1', 'Lock 2', 'Lock 3', 'Lock 4']) await createTrack(page, title, { seconds: 6 })
    await page.goto('/')
    await page.getByTestId('track-row').filter({ hasText: 'Lock 4' }).getByTestId('track-title').click()
    const bar = page.getByTestId('player-bar')
    await expect(bar).toContainText('Lock 4')

    // Half-way through, "Lock 3" is asked for and its file held in memory.
    await expect.poll(() => playerLog(page), { timeout: 20_000 }).toContain('next in memory: "Lock 3"')

    // The phone locked: Chrome would hold back the element's own download.
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    // "Lock 4" ends by itself: "Lock 3" starts from memory.
    await expect(bar).toContainText('Lock 3', { timeout: 20_000 })
    await expect.poll(() => playerLog(page)).toMatch(/load "Lock 3": in memory, then play[\s\S]*play\(\) accepted/)

    // Next at once, from the lock screen, before "Lock 2" is asked for ahead (half-way through
    // "Lock 3"): its file is downloaded first, then played from memory.
    await page.getByRole('button', { name: 'Next track' }).first().click()
    await expect(bar).toContainText('Lock 2', { timeout: 20_000 })
    await expect.poll(() => playerLog(page)).toMatch(
      /load "Lock 2": asking now, then play[\s\S]*screen off: downloading the file before playing[\s\S]*in memory: [\d.]+ MB[\s\S]*play\(\) accepted/,
    )
  })

  test.describe('on Android, with the network cut', () => {
    test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' })

    test('a track that cannot load waits for the screen, then plays, with a notice saying why', async ({ page }) => {
      await signUp(page)
      for (const title of ['Cut 1', 'Cut 2']) await createTrack(page, title, { seconds: 30 })
      await page.goto('/')
      await page.getByTestId('track-row').filter({ hasText: 'Cut 2' }).getByTestId('track-title').click()
      const bar = page.getByTestId('player-bar')
      await expect(bar).toContainText('Cut 2')

      // The phone locked, then Android's battery saver takes the network away: Next cannot load.
      const setScreen = (state: 'hidden' | 'visible') => page.evaluate((value) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value })
        document.dispatchEvent(new Event('visibilitychange'))
      }, state)
      await setScreen('hidden')
      const trackApi = /\/api\/tracks\/[^/]+(\/playback)?$/
      await page.route(trackApi, route => route.abort('internetdisconnected'))
      await page.getByRole('button', { name: 'Next track' }).first().click()
      await expect(page.getByTestId('player-error')).toBeVisible()
      await expect.poll(() => playerLog(page)).toContain('probe: asking every 30 s')

      // The screen on again, and the network with it: "Cut 1" plays.
      await page.unroute(trackApi)
      await setScreen('visible')
      await expect(page.getByTestId('player-error')).toBeHidden()
      await expect(bar).toContainText('Cut 1')
      await expect.poll(() => playerLog(page)).toMatch(/back on screen: loading again[\s\S]*load "Cut 1"[\s\S]*play\(\) accepted/)
      await expect(page.getByText('Playback stopped with the screen off', { exact: true })).toBeVisible()
    })
  })
})
