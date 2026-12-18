/**
 * End-to-end, the player's log (a temporary diagnostic, app/lib/player-log.ts): a track that
 * ends by itself and the next one starting are logged, the end, the next track asked for ahead,
 * its load and play() included; an owner opens the log from the account's menu (the installed
 * app has no address bar), reads it newest first, and clears it. A listener opens it from their
 * menu too, in their own layout: a friend's phone is where playback may go wrong as well.
 */
import { expect, test } from './fixtures'
import { createTrack, signUp } from './helpers'

test('a track change is logged, and the log opens from the account menu and clears', async ({ page }) => {
  test.setTimeout(90_000)
  await signUp(page)
  // The library shows the newest first: "Log two", then "Log one" next.
  await createTrack(page, 'Log one', { seconds: 4 })
  await createTrack(page, 'Log two', { seconds: 4 })
  await page.goto('/')
  await page.getByTestId('track-row').filter({ hasText: 'Log two' }).getByTestId('track-title').click()

  // "Log two" ends by itself and "Log one" plays.
  await expect(page.getByTestId('player-bar')).toContainText('Log one', { timeout: 30_000 })

  // From the account's menu, the way the installed app reaches it.
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Player log' }).click()
  await expect(page).toHaveURL(/\/player-log$/)
  const log = page.getByTestId('player-log')
  await expect(log).toContainText('player   ended "Log two" at 4 s of 4 s')
  await expect(log).toContainText('next asked ahead: "Log one"')
  await expect(log).toContainText('load "Log one"')
  await expect(log).toContainText('play() accepted')
  await expect(log).toContainText('session  state playing (player playing)')
  // Newest first: the page's own opening comes before the track change.
  const text = await log.innerText()
  expect(text.indexOf('load "Log one"')).toBeLessThan(text.indexOf('load "Log two"'))

  await page.getByTestId('player-log-clear').click()
  await expect(page.getByTestId('player-log-empty')).toBeVisible()
})

test('a listener opens the log from their menu, in their own layout', async ({ page }) => {
  await signUp(page, { listener: true })
  await page.getByRole('button', { name: 'Account' }).click()
  await page.getByRole('link', { name: 'Player log' }).click()
  // Not sent back to Shared with me.
  await expect(page).toHaveURL(/\/player-log$/)
  await expect(page.getByRole('heading', { name: 'Player log' })).toBeVisible()
  // The listener's layout: the logo leads to Shared with me, and no owner's section is offered.
  await expect(page.getByRole('link', { name: 'Chronovault home' })).toHaveAttribute('href', '/shared')
  await expect(page.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
})
