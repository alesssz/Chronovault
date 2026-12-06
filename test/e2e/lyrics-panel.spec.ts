/**
 * End-to-end, the full-screen view's lyrics panel (beside the cover, from tablet width) with
 * scrollbars that take room (Windows, Linux, a Mac set to always show them): the scrollbar runs
 * along the panel's border, not 1.5rem (30px) inside it with a strip of empty panel beyond, and
 * the lines start at the panel's padding, as everywhere else in the app (left-aligned).
 * Checked on a shared track's page, which is that view's own layout.
 *
 * Headless Chromium hides scrollbars (`--hide-scrollbars`, one of Playwright's default
 * arguments): they take no room, and the box's edge could not go wrong. This file runs without
 * it, so they take their 15px; a launch option, so it is set for the whole file (a worker of
 * its own), not for one test.
 */
import { expect, test, type Page } from './fixtures'
import { createTrack, signUp, updateTrack, waitForHydration } from './helpers'

// Real scrollbars for every test of this file (see above).
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test('the scrollbar runs along the panel\'s border, and the lines start on the left', async ({ page, browser }) => {
  await signUp(page)
  const trackId = await createTrack(page, 'Framed lyrics')
  // Sixty plain lines (the panel scrolls), the track shared by link.
  const lyrics = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of the song`).join('\n')
  await updateTrack(page, trackId, { visibility: 'unlisted', lyrics })

  /**
   * The panel's frame against its scrolling box and first line: the box's right edge on the
   * panel's inner edge (with the padding on the panel, the scrollbar would sit 30px inside
   * it), and the line starting at the box's own left padding (left-aligned, not centred).
   */
  async function expectFramed(visitor: Page) {
    // The framed panel, and LyricsView's scrolling box inside it.
    const panel = visitor.getByTestId('shared-lyrics')
    const box = panel.locator('.overflow-y-auto').first()
    // The lyrics are in and overflow the box: it has a scrollbar to measure against.
    await expect(box).toHaveAttribute('data-more-below', 'true')
    const measured = await panel.evaluate((element) => {
      const frame = element.getBoundingClientRect()
      const scroller = element.querySelector('.overflow-y-auto')!
      const line = scroller.querySelector('p')!
      // The text itself, not its full-width paragraph.
      const range = document.createRange()
      range.selectNodeContents(line)
      const text = range.getBoundingClientRect()
      return {
        // Inside the panel's 1px border (clientLeft: the border's width, alike on both sides).
        innerRight: frame.right - element.clientLeft,
        boxRight: scroller.getBoundingClientRect().right,
        contentLeft: scroller.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(scroller).paddingLeft),
        lineLeft: text.left,
      }
    })
    expect(Math.abs(measured.boxRight - measured.innerRight)).toBeLessThanOrEqual(1)
    expect(Math.abs(measured.lineLeft - measured.contentLeft)).toBeLessThanOrEqual(1)
  }

  // A visitor on a desktop screen: the lyrics panel beside the cover.
  const visitor = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await visitor.goto(`/t/${trackId}`)
  await waitForHydration(visitor)
  await expectFramed(visitor)
})
