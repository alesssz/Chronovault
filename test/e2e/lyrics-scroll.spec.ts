/**
 * End-to-end, synced lyrics follow playback inside their own box and never move the page: on a
 * phone the share page's lyrics sit in the page's flow, under the player, and a visitor who
 * scrolled back up (to the track list, the vote buttons…) must stay there while every new line
 * scrolls the lyrics box alone (scrollIntoView would scroll the whole page down to each line).
 * And the box says it scrolls: its bottom edge fades while there is more below (a box ending on a
 * cut line gives no hint), and stops fading at the end.
 */
import { expect, test } from './fixtures'
import { createTrack, signUp, updateTrack, waitForHydration } from './helpers'

test.describe('synced lyrics scrolling', () => {
  test('a new line scrolls the lyrics box, never the page', async ({ page, browser }) => {
    await signUp(page)
    // Long enough for many lines to go by while the test watches.
    const id = await createTrack(page, 'Scrolling lyrics', { seconds: 60 })

    // The track shared by link, with eighty synced lines, one every 0.4 s: far more than the box shows.
    const lines = Array.from({ length: 80 }, (_, i) => ({ time: i * 0.4, text: `Line ${i + 1} of the song` }))
    await updateTrack(page, id, { visibility: 'unlisted', lyricsSynced: lines, lyrics: lines.map(l => l.text).join('\n') })

    // A visitor on a phone-sized screen.
    const visitor = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage()
    await visitor.goto(`/t/${id}`)
    await waitForHydration(visitor)
    await visitor.getByTestId('shared-play').click()

    // Back to the top of the page, as a visitor scrolling up to the player would be.
    await visitor.evaluate(() => window.scrollTo(0, 0))
    // The lyrics box, and its scroll position read in the page.
    const box = visitor.getByTestId('shared-lyrics').locator('.overflow-y-auto').first()
    const boxScroll = () => box.evaluate(el => el.scrollTop)

    // The lines go by: the box follows them…
    await expect.poll(boxScroll, { timeout: 15_000 }).toBeGreaterThan(200)
    // …and the page has not moved.
    expect(await visitor.evaluate(() => window.scrollY)).toBe(0)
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
    // The lyrics box (LyricsView's), marked while its bottom edge fades.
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
