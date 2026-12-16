/**
 * End-to-end, leaving the upload page while files are in progress: going to another page of the
 * app asks first, in the app's own dialog (Stay or Leave), as closing the tab does. Staying keeps
 * everything going; leaving lets the file in progress finish, and the files not started yet are
 * not uploaded, so no queue carries on in the background with nothing showing it. The list itself
 * stays for the session: a file's Edit leads to its editor, whose back button returns to it.
 */
import { expect, test, type Page } from './fixtures'
import { listTracks, makeWav, signUp } from './helpers'

/** How many tracks the library holds. */
async function trackCount(page: Page): Promise<number> {
  return (await listTracks(page)).length
}

test.describe('leaving the upload page', () => {
  test('asks first; once left, only the file in progress is uploaded', async ({ page }) => {
    await signUp(page)
    await page.goto('/tracks/new')

    // The first file's upload to storage held back a few seconds: it is still in progress when
    // the test tries to leave.
    let held = false
    await page.route(url => url.pathname.includes('/storage/v1/s3/'), async (route) => {
      if (route.request().method() === 'PUT' && !held) {
        held = true
        await new Promise(resolve => setTimeout(resolve, 4_000))
      }
      await route.continue()
    })

    // Each file's first request: its upload address (POST /api/tracks/upload-url), asked once the
    // file is analyzed and converted. When each went out (ms, the test's clock).
    const uploadUrlRequests: number[] = []
    page.on('request', (request) => {
      if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/tracks/upload-url') uploadUrlRequests.push(Date.now())
    })
    // When the files were picked: the first one's preparation is timed from here.
    const pickedAt = Date.now()

    // Three files at once: one is processed at a time, the other two wait their turn.
    await page.locator('input[type="file"]').setInputFiles(['one', 'two', 'three'].map(name => ({
      name: `${name}.wav`,
      mimeType: 'audio/wav',
      buffer: makeWav(),
    })))
    await expect(page.locator('[data-testid="upload-item"][data-status="uploading"]')).toHaveCount(1)

    // Back to the library: the app's question comes (never the browser's box); staying keeps the
    // page and its uploads.
    // Any box of the browser's own (window.confirm), dismissed: there must be none.
    const browserDialogs: string[] = []
    page.on('dialog', (dialog) => {
      browserDialogs.push(dialog.type())
      void dialog.dismiss()
    })
    const question = page.getByRole('dialog', { name: 'Uploads in progress' })
    await page.getByRole('link', { name: 'Back to library' }).click()
    await expect(question).toBeVisible()
    // Uploads cannot be saved for later: no Save and leave.
    await expect(question.getByRole('button', { name: 'Save and leave' })).toHaveCount(0)
    await question.getByRole('button', { name: 'Stay' }).click()
    await expect(question).toBeHidden()
    await expect(page).toHaveURL(/\/tracks\/new$/)

    // Asked again, and this time leaving.
    await page.getByRole('link', { name: 'Back to library' }).click()
    await question.getByRole('button', { name: 'Leave', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    expect(browserDialogs).toEqual([])

    // The file in progress finishes and is registered…
    await expect.poll(() => trackCount(page), { timeout: 20_000 }).toBe(1)
    // …and the two waiting files never start. A file that starts asks for its upload address once
    // analyzed and converted, so the test waits three times as long as the first file took for
    // that (at least a second): a window that follows the machine's speed, where a fixed delay
    // could pass on a slow runner with the queue carrying on.
    const preparation = uploadUrlRequests[0]! - pickedAt
    await page.waitForTimeout(Math.max(1_000, 3 * preparation))
    expect(uploadUrlRequests, 'upload addresses asked (the first file only)').toHaveLength(1)
    expect(await trackCount(page)).toBe(1)

    // Back on the upload page: the finished file is still listed, the two that never started are not.
    await page.locator('a[href="/tracks/new"]:visible').first().click()
    await expect(page).toHaveURL(/\/tracks\/new$/)
    await expect(page.getByTestId('upload-item')).toHaveCount(1)
    await expect(page.getByTestId('upload-item')).toHaveAttribute('data-status', 'done')
  })

  test('a file\'s Edit leads to its editor, and back to the list as it was', async ({ page }) => {
    await signUp(page)
    await page.goto('/tracks/new')
    await page.locator('input[type="file"]').setInputFiles(['first', 'second'].map(name => ({
      name: `${name}.wav`,
      mimeType: 'audio/wav',
      buffer: makeWav(),
    })))
    const rows = page.getByTestId('upload-item')
    await expect(page.locator('[data-testid="upload-item"][data-status="done"]')).toHaveCount(2, { timeout: 30_000 })

    await rows.filter({ hasText: 'first' }).getByRole('link', { name: 'Edit' }).click()
    await expect(page).toHaveURL(/\/tracks\/[^/]+\/edit\?from=uploads$/)
    await page.getByRole('link', { name: 'Back to uploads' }).click()

    await expect(page).toHaveURL(/\/tracks\/new$/)
    await expect(rows).toHaveCount(2)
    await expect(rows.filter({ hasText: 'second' }).getByRole('link', { name: 'Edit' })).toBeVisible()
  })
})
