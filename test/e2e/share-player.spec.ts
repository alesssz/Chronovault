/**
 * End-to-end, playing on the share pages, which have the app's player bar once something plays:
 * no bar before Play; previous / next on a shared playlist, the volume (a slider with a mouse; on a
 * phone no control at all, at full level whatever was saved), the full-screen view without the owner's
 * tools, and playback going on with the screen off: the page hidden and no frames drawn, the next
 * track still starts by itself and its play is still counted. And the volume saved on the device
 * shows on a shared track's page. On a playlist's page the row shown as playing is the one being moved to (even
 * while it loads), a click on the one before goes back to it, a second click on the row playing
 * pauses it, and after a failed track Play all tries that track again. Shuffle plays it in a
 * random order.
 */
import { expect, test, type Page } from './fixtures'
import { createPlaylist, createTrack, listTracks, seedLibrary, signUp, updateTrack, waitForHydration } from './helpers'

/**
 * Three 12-second tracks: long enough for the checks between two track changes (previous and
 * next start playing at once), short enough to wait for one to end (a play at 6 s, completed at
 * 10.8 s).
 */
const TRACKS = ['Tide 1', 'Tide 2', 'Tide 3']
const SECONDS = 12

/** The owner's account with the three tracks in an unlisted playlist. Returns the playlist and track ids. */
async function sharedPlaylist(page: Page): Promise<{ playlist: string, ids: Record<string, string> }> {
  await signUp(page)
  const ids: Record<string, string> = {}
  for (const title of TRACKS) ids[title] = await createTrack(page, title, { seconds: SECONDS })
  const playlist = await createPlaylist(page, { title: 'Tides', visibility: 'unlisted', trackIds: TRACKS.map(t => ids[t]!) })
  return { playlist, ids }
}

test.describe('share page player', () => {
  test('previous / next, volume, full screen, the screen off, and a phone at full volume', async ({ page, browser }) => {
    test.setTimeout(150_000)
    const { playlist, ids } = await sharedPlaylist(page)
    const url = `/p/${playlist}`

    // --- A visitor on a desktop ---
    const desktop = await browser.newContext()
    const visitor = await desktop.newPage()
    await visitor.goto(url)
    await waitForHydration(visitor)
    // A playlist with tracks is never called empty, and nothing plays yet: no player bar.
    await expect(visitor.getByTestId('shared-playlist-track')).toHaveCount(3)
    await expect(visitor.getByTestId('shared-playlist-empty')).toHaveCount(0)
    const bar = visitor.getByTestId('player-bar')
    await expect(bar).toHaveCount(0)

    // Play all brings the bar, on the first track.
    await visitor.getByTestId('shared-play').click()
    const nowPlaying = bar.getByTestId('player-title')
    await expect(nowPlaying).toHaveText('Tide 1')

    // Previous and next move through the playlist.
    await bar.getByRole('button', { name: 'Next track' }).click()
    await expect(nowPlaying).toHaveText('Tide 2')
    await bar.getByRole('button', { name: 'Previous track' }).click()
    await expect(nowPlaying).toHaveText('Tide 1')

    // The volume: mute (and back), and a slider where the page can set it.
    await bar.getByRole('button', { name: 'Mute' }).click()
    await expect(bar.getByRole('button', { name: 'Unmute' })).toBeVisible()
    await bar.getByRole('button', { name: 'Unmute' }).click()
    await expect(bar.getByRole('slider', { name: 'Volume' })).toBeVisible()

    // The full-screen view, without the owner's tools; shuffle, repeat and Up next are the library's.
    await expect(bar.getByTestId('player-shuffle')).toHaveCount(0)
    await expect(bar.getByTestId('player-queue')).toHaveCount(0)
    await bar.getByTestId('player-expand').click()
    const expanded = visitor.getByTestId('player-expanded')
    await expect(expanded).toContainText('Tide 1')
    await expect(expanded.getByRole('button', { name: 'Edit track' })).toHaveCount(0)
    await expect(expanded.getByRole('button', { name: 'Up next' })).toHaveCount(0)
    await expanded.getByRole('button', { name: 'Collapse player' }).click()
    await expect(expanded).toBeHidden()

    // --- The screen goes off while Tide 1 plays: no frames, page hidden ---
    // A fresh visit: nothing playing (previous and next above started the music).
    await visitor.reload()
    await waitForHydration(visitor)
    await expect(bar).toHaveCount(0)
    // Tide 2 must still start by itself when Tide 1 ends, and its play be counted:
    // that needs the position, reported by timeupdate once frames stop.
    const tide2Completed = visitor.waitForRequest(request => request.url().endsWith('/api/plays')
      && request.method() === 'POST'
      && (request.postDataJSON() as { trackId: string, completed: boolean }).trackId === ids['Tide 2']
      && (request.postDataJSON() as { completed: boolean }).completed, { timeout: 2 * SECONDS * 1000 + 15_000 })
    await visitor.getByTestId('shared-play').click()
    await expect(visitor.getByTestId('shared-play')).toHaveAccessibleName('Pause')
    await visitor.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' })
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
      // A hidden page draws no frames: the ones asked for from now on never come.
      window.requestAnimationFrame = () => 0
      document.dispatchEvent(new Event('visibilitychange'))
    })
    // Tide 1 to its end, then 90% of Tide 2: a few seconds of margin on top.
    await tide2Completed
    // Closed here, not with the test: its hidden page would go on playing beside the phone's.
    await desktop.close()

    // --- A visitor on a phone: the bar, then the full-screen view ---
    const phone = await browser.newContext({ viewport: { width: 412, height: 700 }, isMobile: true, hasTouch: true })
    // A low volume already saved on this phone, and a recorder of every
    // level the page gives an audio element: on a touch screen it must play at full volume.
    await phone.addInitScript(() => {
      localStorage.setItem('chronovault:volume', '0.3')
      const recorder = window as unknown as { __volumes: number[] }
      recorder.__volumes = []
      // The browser's own volume property, wrapped to record the writes.
      const volume = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume')!
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
        configurable: true,
        get() {
          return volume.get!.call(this)
        },
        set(value: number) {
          recorder.__volumes.push(value)
          volume.set!.call(this, value)
        },
      })
    })
    const phoneVisitor = await phone.newPage()
    await phoneVisitor.goto(url)
    await waitForHydration(phoneVisitor)
    const phoneBar = phoneVisitor.getByTestId('player-bar')
    await expect(phoneBar).toHaveCount(0)

    // Play all: the bar, with Tide 1; its title area opens the full-screen view.
    await phoneVisitor.getByTestId('shared-play').click()
    await expect(phoneBar).toContainText('Tide 1')
    await phoneBar.getByTestId('player-track-area').click()
    const phoneExpanded = phoneVisitor.getByTestId('player-expanded')
    await expect(phoneExpanded).toBeVisible()

    // The volume on a touch screen: no control in the full-screen view (the phone's own buttons set it).
    await expect(phoneExpanded.getByRole('button', { name: /^(Mute|Unmute)$/ })).toHaveCount(0)
    await expect(phoneVisitor.getByRole('slider', { name: 'Volume' })).toHaveCount(0)
    // The page plays at full level: the 0.3 saved on the device is never applied.
    const levels = await phoneVisitor.evaluate(() => (window as unknown as { __volumes: number[] }).__volumes)
    expect(levels.length).toBeGreaterThan(0)
    expect(levels.every(level => level === 1)).toBe(true)
  })

  test('the volume saved on this device shows on a shared track\'s page', async ({ page, browser }) => {
    await signUp(page)
    await seedLibrary(page, 1)
    // The seeded track, shared by link; its id.
    const id = (await listTracks(page))[0]!.id
    await updateTrack(page, id, { visibility: 'unlisted' })

    const desktop = await browser.newContext()
    // A visitor who left the volume at 30% on an earlier visit (saved before any page runs).
    await desktop.addInitScript(() => localStorage.setItem('chronovault:volume', '0.3'))
    const visitor = await desktop.newPage()
    await visitor.goto(`/t/${id}`)
    await waitForHydration(visitor)
    // The track's page is a player itself: its own bar of controls holds the volume.
    const bar = visitor.getByTestId('shared-expanded-bar')
    await expect(bar.getByRole('slider', { name: 'Volume' })).toHaveAttribute('aria-valuenow', '30')
    await expect(bar.getByRole('button', { name: 'Mute' }).locator('.iconify')).toHaveClass(/volume-1/)
  })

  test('a playlist page follows the track being moved to, and retries a failed one', async ({ page, browser }) => {
    test.setTimeout(150_000)
    const { playlist, ids } = await sharedPlaylist(page)
    const desktop = await browser.newContext()
    // A visitor on the playlist's page, with Tide 1 playing.
    const visitor = await desktop.newPage()
    await visitor.goto(`/p/${playlist}`)
    await waitForHydration(visitor)
    const rows = visitor.getByTestId('shared-playlist-track')
    const nowPlaying = visitor.getByTestId('player-bar').getByTestId('player-title')
    const play = visitor.getByTestId('shared-play')
    await rows.nth(0).getByRole('button').first().click()
    await expect(play).toHaveAccessibleName('Pause')
    // A second click on the row playing pauses it, a third resumes it, as on the owner's page.
    await rows.nth(0).getByRole('button').first().click()
    await expect(play).toHaveAccessibleName('Play all')
    await rows.nth(0).getByRole('button').first().click()
    await expect(play).toHaveAccessibleName('Pause')

    // --- Tide 3 chosen, its address held back: while it loads, it is Tide 3 that shows ---
    // The address of the track being moved to, held until the test lets it go.
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    // Tide 3's address requests, from then on (the first one is held).
    const tide3 = new RegExp(`/tracks/${ids['Tide 3']}/playback$`)
    await visitor.route(tide3, async (route) => {
      await held
      await route.continue()
    })
    await rows.nth(2).getByRole('button').first().click()
    // Tide 3 shows as playing although Tide 1 is still the loaded track.
    await expect(rows.nth(2).getByRole('button').first()).toHaveAttribute('aria-current', 'true')
    await expect(nowPlaying).toHaveText('Tide 3')
    // A click back on Tide 1 meanwhile goes back to it (instead of pausing the track loading).
    await rows.nth(0).getByRole('button').first().click()
    release()
    await expect(nowPlaying).toHaveText('Tide 1')
    await expect(play).toHaveAccessibleName('Pause')
    await visitor.unroute(tide3)

    // --- Tide 2 fails to load: Play all tries Tide 2 again, not Tide 1 ---
    // Tide 2's address requests: refused once, then let through. A 404, which $fetch does not
    // retry by itself (it retries a 503 once, and the track would simply load).
    const tide2 = new RegExp(`/tracks/${ids['Tide 2']}/playback$`)
    let refusals = 0
    await visitor.route(tide2, async (route) => {
      if (refusals++ === 0) await route.fulfill({ status: 404, contentType: 'application/json', body: '{"statusCode":404}' })
      else await route.continue()
    })
    await rows.nth(1).getByRole('button').first().click()
    await expect(nowPlaying).toHaveText('Tide 2')
    await expect(visitor.getByTestId('player-error')).toBeVisible()
    // Expected well within 12 s: starting over from Tide 1 would also reach Tide 2, but only
    // once Tide 1 ends.
    const retried = visitor.waitForRequest(tide2, { timeout: 5_000 })
    await play.click()
    await retried
    await expect(play).toHaveAccessibleName('Pause')
    await expect(nowPlaying).toHaveText('Tide 2')
  })

  test('Shuffle plays a shared playlist in a random order', async ({ page, browser }) => {
    const { playlist } = await sharedPlaylist(page)
    const context = await browser.newContext()
    // Every draw at 0: Fisher–Yates turns Tide 1, 2, 3 into Tide 2, 3, 1.
    await context.addInitScript(() => {
      Math.random = () => 0
    })
    const visitor = await context.newPage()
    await visitor.goto(`/p/${playlist}`)
    await waitForHydration(visitor)
    await visitor.getByTestId('shared-shuffle').click()
    const bar = visitor.getByTestId('player-bar')
    await expect(bar.getByTestId('player-title')).toHaveText('Tide 2')
    await bar.getByRole('button', { name: 'Next track' }).click()
    await expect(bar.getByTestId('player-title')).toHaveText('Tide 3')
  })
})
