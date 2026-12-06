/**
 * End-to-end, synced lyrics follow playback inside their own box, on a shared track's page (the
 * full-screen view's own layout): on a phone its lyrics view, where the box scrolls by itself as
 * the lines go by. And the box says it scrolls: on a desktop, in the panel beside the cover, its
 * bottom edge fades while there is more below (a box ending on a cut line gives no hint), and
 * stops fading at the end.
 */
import { expect, test } from './fixtures'
import { createTrack, signUp, updateTrack, waitForHydration } from './helpers'

test.describe('synced lyrics scrolling', () => {
  test('a new line scrolls the lyrics box', async ({ page, browser }) => {
    await signUp(page)
    // Long enough for many lines to go by while the test watches.
    const id = await createTrack(page, 'Scrolling lyrics', { seconds: 60 })

    // The track shared by link, with eighty synced lines, one every 0.4 s: far more than the box shows.
    const lines = Array.from({ length: 80 }, (_, i) => ({ time: i * 0.4, text: `Line ${i + 1} of the song` }))
    await updateTrack(page, id, { visibility: 'unlisted', lyricsSynced: lines, lyrics: lines.map(l => l.text).join('\n') })

    // A visitor on a phone-sized screen: Lyrics, beside Play, opens the lyrics view; its Play starts the track.
    const visitor = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    await visitor.goto(`/t/${id}`)
    await waitForHydration(visitor)
    await visitor.getByTestId('player-lyrics-toggle').click()
    const view = visitor.getByTestId('shared-lyrics-view')
    await view.getByRole('button', { name: 'Play' }).click()

    // The lyrics box, and its scroll position: the lines go by, the box follows them.
    const box = view.locator('.overflow-y-auto').first()
    await expect.poll(() => box.evaluate(el => el.scrollTop), { timeout: 15_000 }).toBeGreaterThan(200)

    // Lyrics, still beside Play and lit, goes back to the normal view.
    const lyricsButton = view.getByRole('button', { name: 'Lyrics' })
    await expect(lyricsButton).toHaveAttribute('aria-pressed', 'true')
    await lyricsButton.click()
    await expect(view).toHaveCount(0)
  })

  test('the box fades at its bottom edge while there is more below, not at the end', async ({ page, browser }) => {
    await signUp(page)
    const id = await createTrack(page, 'Fading lyrics')
    // Sixty plain lines, far more than the panel shows.
    const lyrics = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of the song`).join('\n')
    await updateTrack(page, id, { visibility: 'unlisted', lyrics })
    const visitor = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
    await visitor.goto(`/t/${id}`)
    await waitForHydration(visitor)
    // The lyrics box of the panel beside the cover (LyricsView's), marked while its bottom edge fades.
    const box = visitor.getByTestId('shared-lyrics').locator('.overflow-y-auto').first()
    await expect(box).toHaveAttribute('data-more-below', 'true')
    expect(await box.evaluate(el => getComputedStyle(el).maskImage)).toContain('linear-gradient')
    // At the end, the last line reads whole.
    await box.evaluate((el) => {
      el.scrollTop = el.scrollHeight
    })
    await expect(box).not.toHaveAttribute('data-more-below')
    expect(await box.evaluate(el => getComputedStyle(el).maskImage)).toBe('none')
  })
})
