/**
 * End-to-end, playlists: create from a track's menu, add, reorder (persisted), play all, share;
 * a visitor plays private tracks inside the playlist only, and downloads nothing; private again → 404. "Play all"
 * starts the playlist even while one of its tracks is playing from the library; Shuffle turns shuffle on and starts
 * it from a random track. The library filters by playlist, and finds the tracks in none, following additions
 * without a reload.
 */
import { expect, test, type Page } from './fixtures'
import { clickAndWaitForApi, createPlaylist, createTrack, listTracks, seedLibrary, signUp, uniqueId, waitForHydration } from './helpers'

// The playlist page saves its details with PATCH /api/playlists/:id.
const SAVE_PLAYLIST = { method: 'PATCH', path: /^\/api\/playlists\/[0-9a-f-]+$/ }

/** Opens a library row's menu and its "Add to playlist" submenu. */
async function openAddToPlaylist(page: Page, trackTitle: string) {
  const row = page.getByTestId('track-row').filter({ hasText: trackTitle })
  await row.getByRole('button', { name: `Actions for ${trackTitle}` }).click()
  await page.getByRole('menuitem', { name: 'Add to playlist' }).click()
}

test.describe('playlists', () => {
  test('create, fill, reorder and share a playlist; private tracks play only through it', async ({ page, browser, context, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await signUp(page)
    const first = `first-${uniqueId()}`
    const second = `second-${uniqueId()}`
    // Both tracks stay private: the first is only audible through the playlist.
    const firstId = await createTrack(page, first)
    await createTrack(page, second)
    await page.goto('/')

    // --- A new playlist from a track's menu ---
    const title = `mix-${uniqueId()}`
    await openAddToPlaylist(page, first)
    await page.getByRole('menuitem', { name: 'New playlist…' }).click()
    await page.getByTestId('playlist-create-title').fill(title)
    await page.getByTestId('playlist-create-submit').click()
    await expect(page).toHaveURL(/\/playlists\/[0-9a-f-]{36}$/)
    await expect(page.getByTestId('playlist-title')).toHaveText(title)
    await expect(page.getByTestId('playlist-track')).toHaveCount(1)

    // --- Adding a second track to the existing playlist ---
    await page.getByRole('link', { name: 'Library' }).click()
    await openAddToPlaylist(page, second)
    await page.getByRole('menuitem', { name: title }).click()
    await expect(page.getByText(`Added to ${title}`).first()).toBeVisible()

    // --- The playlist page: order, reorder, details ---
    await page.getByRole('link', { name: 'Playlists' }).click()
    await page.getByTestId('playlist-card').filter({ hasText: title }).click()
    const rows = page.getByTestId('playlist-track')
    await expect(rows.getByTestId('playlist-track-title')).toHaveText([new RegExp(first), new RegExp(second)])

    await rows.nth(1).getByRole('button', { name: `Actions for ${second}` }).click()
    await page.getByRole('menuitem', { name: 'Move up' }).click()
    await expect(rows.getByTestId('playlist-track-title')).toHaveText([new RegExp(second), new RegExp(first)])

    // The order is saved: it survives a reload.
    await page.reload()
    await expect(rows.getByTestId('playlist-track-title')).toHaveText([new RegExp(second), new RegExp(first)])

    // Play all starts the playlist in the player bar.
    await page.getByTestId('playlist-play').click()
    await expect(page.getByTestId('player-bar').getByTestId('player-title')).toHaveText(second)

    const shareBox = page.getByTestId('share-box')
    await expect(shareBox).toContainText('Private: only you can listen')
    // Description and visibility are details, changed in their dialog (from the sharing box too).
    await page.getByTestId('playlist-change-visibility').click()
    const details = page.getByRole('dialog', { name: 'Edit playlist details' })
    await details.getByTestId('playlist-field-description').fill('Songs for the road.')
    await details.getByText('Unlisted', { exact: true }).click()
    await clickAndWaitForApi(page, details.getByTestId('save-playlist'), SAVE_PLAYLIST)
    await expect(page.getByText('Changes saved').first()).toBeVisible()
    // Saved: the dialog closes, and the description shows under the title.
    await expect(details).toBeHidden()
    await expect(page.getByTestId('playlist-description')).toHaveText('Songs for the road.')
    await expect(page.getByTestId('private-tracks-warning')).toContainText('2 private tracks included')
    // Who can listen, in a playlist's words; and the cover's note names the initials too.
    await expect(shareBox).toContainText('every track in this playlist')
    await expect(page.getByTestId('playlist-cover-hint')).toContainText('or its initials when they have none')

    await shareBox.getByTestId('copy-share-link').click()
    const shareUrl = await page.evaluate(() => navigator.clipboard.readText())
    expect(shareUrl).toMatch(new RegExp(`^${baseURL}/p/[0-9a-f-]{36}$`))
    const playlistId = shareUrl.split('/p/')[1]!

    // --- A visitor without an account ---
    const visitor = await (await browser.newContext()).newPage()
    expect((await visitor.goto(shareUrl))?.status()).toBe(200)

    await expect(visitor.getByTestId('shared-playlist-title')).toHaveText(title)
    await expect(visitor.getByTestId('shared-playlist-description')).toHaveText('Songs for the road.')
    await expect(visitor.locator('meta[property="og:title"]')).toHaveAttribute('content', title)
    await expect(visitor.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow')
    const visitorRows = visitor.getByTestId('shared-playlist-track')
    await expect(visitorRows).toHaveText([new RegExp(second), new RegExp(first)])

    // Private tracks play inside the playlist (once the page is interactive)…
    await waitForHydration(visitor)
    await visitorRows.filter({ hasText: first }).getByRole('button').first().click()
    await expect(visitor.getByTestId('player-bar').getByTestId('player-title')).toHaveText(first)
    await expect(visitor.getByTestId('shared-play')).toHaveAccessibleName('Pause')
    // …with nothing to download, private or not.
    await expect(visitor.getByRole('button', { name: /download/i })).toHaveCount(0)

    // …but still have no page of their own, and nothing private leaks through the API.
    expect((await visitor.request.get(`/api/shared/${firstId}`)).status()).toBe(404)
    const body = await (await visitor.request.get(`/api/shared/playlists/${playlistId}`)).json() as Record<string, unknown>
    expect(JSON.stringify(body)).not.toMatch(/sunoPrompt|mastered|audioPath|audio_path|fileExtension|downloadable/)
    expect((await visitor.request.get(`/api/playlists/${playlistId}`)).status()).toBe(401)

    // --- Back to private: the link stops working immediately ---
    await page.getByTestId('playlist-edit-details').click()
    await details.getByText('Private', { exact: true }).click()
    // Wait for the server, not the toast: the first save's toast may still be
    // on screen, and the visitor must only try once the playlist is private.
    await clickAndWaitForApi(page, details.getByTestId('save-playlist'), SAVE_PLAYLIST)

    expect((await visitor.goto(shareUrl))?.status()).toBe(404)
    await expect(visitor.getByTestId('shared-not-found')).toContainText('Playlist not available')
    expect((await visitor.request.get(`/api/shared/playlists/${playlistId}/tracks/${firstId}/playback`)).status()).toBe(404)
  })

  test('"Play all" starts the playlist even while one of its tracks plays from the library', async ({ page }) => {
    await signUp(page)
    await seedLibrary(page, 3)
    // A playlist of Track 003 then Track 001; its id.
    const tracks = await listTracks(page)
    const idOf = (title: string) => tracks.find(t => t.title === title)!.id
    const playlistId = await createPlaylist(page, { title: 'Road', trackIds: [idOf('Track 003'), idOf('Track 001')] })

    // Track 001 plays from the library; "repeat one" keeps it there (the seeded tracks last 0.1 s).
    await page.goto('/')
    await page.getByTestId('track-row').filter({ hasText: 'Track 001' }).getByTestId('track-title').click()
    // The player bar, its title and its repeat button (off → all → one).
    const bar = page.getByTestId('player-bar')
    const playing = bar.getByTestId('player-title')
    await expect(playing).toHaveText('Track 001')
    const repeatButton = bar.getByTestId('player-repeat')
    await repeatButton.click()
    await repeatButton.click()
    await expect(repeatButton).toHaveAttribute('aria-label', 'Repeat: one')

    // The playlist's page, reached inside the app so the library goes on playing: not this playlist.
    await page.getByRole('link', { name: 'Playlists' }).click()
    await page.getByTestId('playlist-card').filter({ hasText: 'Road' }).click()
    await expect(page).toHaveURL(`/playlists/${playlistId}`)
    const playAll = page.getByTestId('playlist-play')
    await expect(playAll).toHaveText('Play all')
    // Track 001 is in the playlist too, yet the button starts the playlist instead of pausing the library.
    await playAll.click()
    await expect(playing).toHaveText('Track 003')
    await expect(playAll).toHaveText('Pause')
  })

  test('the library filters by playlist, and finds the tracks in none', async ({ page }) => {
    await signUp(page)
    const filedId = await createTrack(page, 'Filed')
    await createTrack(page, 'Loose')
    const versionsId = await createTrack(page, 'Sent')
    await createPlaylist(page, { title: 'Road', trackIds: [filedId] })
    // A group of versions is a feedback round, not a playlist: its track stays "in no playlist".
    await createPlaylist(page, { title: 'Sent – versions', purpose: 'versions', visibility: 'unlisted', trackIds: [versionsId] })
    await page.goto('/')

    // A row's title cell holds its badges too ("Draft"): titles are matched at its start.
    const rows = page.getByTestId('track-row').getByTestId('track-title')
    const filter = page.getByRole('combobox', { name: 'Filter by playlist' })
    /** Picks an option of the playlist filter. */
    async function choose(option: string) {
      await filter.click()
      await page.getByRole('option', { name: option, exact: true }).click()
    }

    // Only the playlists holding tracks are offered: the group of versions is not.
    await filter.click()
    await expect(page.getByRole('option')).toHaveText(['All playlists', 'In no playlist', 'Road'])
    await page.keyboard.press('Escape')

    await choose('Road')
    await expect(rows).toHaveText([/^Filed/])
    await expect(page.getByTestId('library-count')).toHaveText('1 of 3 tracks')

    await choose('In no playlist')
    await expect(rows).toHaveText([/^Sent/, /^Loose/])

    // Added to Road from its row: it leaves "In no playlist" at once, no reload.
    await openAddToPlaylist(page, 'Loose')
    await page.getByRole('menuitem', { name: 'Road' }).click()
    await expect(page.getByText('Added to Road').first()).toBeVisible()
    await expect(rows).toHaveText([/^Sent/])
    await choose('Road')
    await expect(rows).toHaveText([/^Loose/, /^Filed/])
  })

  test('Shuffle turns shuffle on and plays the playlist from a random track', async ({ page }) => {
    await signUp(page)
    const ids = [await createTrack(page, 'First', { seconds: 30 }), await createTrack(page, 'Second', { seconds: 30 })]
    const playlistId = await createPlaylist(page, { title: 'Road', trackIds: ids })
    // Every draw at 0: the random start is the playlist's first track.
    await page.addInitScript(() => {
      Math.random = () => 0
    })
    await page.goto(`/playlists/${playlistId}`)
    await page.getByTestId('playlist-shuffle').click()
    const bar = page.getByTestId('player-bar')
    await expect(bar.getByTestId('player-title')).toHaveText('First')
    // Shuffle stays on in the player, as the bar's own button would leave it.
    await expect(bar.getByTestId('player-shuffle')).toHaveAttribute('aria-label', 'Shuffle: on')
    await expect(page.getByTestId('playlist-play')).toHaveAccessibleName('Pause')
  })
})
