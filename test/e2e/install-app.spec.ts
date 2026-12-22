/**
 * End-to-end, installing the app. Chrome hands the page its install dialog with
 * `beforeinstallprompt`, which a test cannot get from a real install check: each test fires one
 * whose dialog only records that it opened. The account menu offers "Install app" once the dialog
 * is handed over, opens it, and offers nothing more once accepted; on a touch screen the library's
 * banner does the same, and once closed stays closed; an iPhone, whose browsers have no dialog,
 * gets the Share menu's steps.
 */
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { signUp } from './helpers'

/** Fires the browser's install offer; its dialog sets `window.installPrompted` and is accepted. */
async function offerInstall(page: Page) {
  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(event, {
      prompt: async () => {
        Object.assign(window, { installPrompted: true })
      },
      userChoice: Promise.resolve({ outcome: 'accepted' }),
    })
    window.dispatchEvent(event)
  })
}

const prompted = (page: Page) => page.evaluate(() => 'installPrompted' in window)

test('the account menu opens the browser\'s install dialog, then offers it no more', async ({ page }) => {
  await signUp(page)
  await offerInstall(page)
  // With a mouse, no banner: the menu is the way.
  await expect(page.getByTestId('install-banner')).toBeHidden()

  const account = page.getByRole('banner').getByRole('button', { name: 'Account' })
  await account.click()
  await page.getByRole('button', { name: 'Install app' }).click()
  expect(await prompted(page)).toBe(true)

  await account.click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Install app' })).toBeHidden()
})

test.describe('on a touch screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('the library\'s banner installs the app', async ({ page }) => {
    await signUp(page)
    await offerInstall(page)
    const banner = page.getByTestId('install-banner')
    await banner.getByRole('button', { name: 'Install' }).click()
    expect(await prompted(page)).toBe(true)
    await expect(banner).toBeHidden()
  })

  test('the banner, once closed, stays closed; the menu still offers the install', async ({ page }) => {
    await signUp(page)
    await offerInstall(page)
    await page.getByTestId('install-banner').getByRole('button', { name: 'Close' }).click()
    await expect(page.getByTestId('install-banner')).toBeHidden()

    await page.reload()
    await expect(page.getByRole('heading', { name: 'Your library', exact: true })).toBeVisible()
    await offerInstall(page)
    await page.getByRole('banner').getByRole('button', { name: 'Account' }).click()
    await expect(page.getByRole('button', { name: 'Install app' })).toBeVisible()
    await expect(page.getByTestId('install-banner')).toBeHidden()
  })
})

test.describe('on an iPhone', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' })

  test('"Install app" shows the Share menu\'s steps', async ({ page }) => {
    await signUp(page)
    await page.getByRole('banner').getByRole('button', { name: 'Account' }).click()
    await page.getByRole('button', { name: 'Install app' }).click()
    const dialog = page.getByRole('dialog', { name: 'Install Chronovault' })
    await expect(dialog.getByTestId('install-steps')).toContainText('Add to Home Screen')
  })
})
