/**
 * End-to-end, cacheable covers: the library shows covers at stable app
 * addresses (/api/covers/...) that the browser may keep for a year, the
 * address changes only when the cover does, and only the owner can read it.
 */
import { expect, test, type Page } from './fixtures'
import { clickAndWaitForApi, createTrack, signUp, TINY_PNG, uniqueId } from './helpers'

/**
 * Sets a cover from the edit page (keeping the crop editor's centered square)
 * and waits until the server has saved it (PATCH /api/tracks/:id): the
 * "Cover updated" toast of an earlier call may still be on screen.
 */
async function setCover(page: Page): Promise<void> {
  await page.getByTestId('cover-input').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: TINY_PNG })
  await clickAndWaitForApi(page, page.getByTestId('crop-confirm'), { method: 'PATCH', path: /^\/api\/tracks\/[0-9a-f-]+$/ })
}

test.describe('cover cache', () => {
  test('covers have stable, cacheable, owner-only addresses', async ({ page, browser }) => {
    await signUp(page)
    const title = `cache-${uniqueId()}`
    const id = await createTrack(page, title)
    await page.goto(`/tracks/${id}/edit`)
    await setCover(page)

    // --- The library shows the cover at an app address… ---
    await page.goto('/')
    const cover = page.getByRole('img', { name: `Cover of ${title}` }).first()
    await expect(cover).toHaveAttribute('src', /^\/api\/covers\/tracks\/[0-9a-f-]+\?v=/)
    const src = (await cover.getAttribute('src'))!

    // …served as an image the browser keeps for a year (overriding the /api no-store).
    const response = await page.request.get(src)
    expect(response.status()).toBe(200)
    expect(response.headers()['content-type']).toBe('image/webp')
    expect(response.headers()['cache-control']).toBe('private, max-age=31536000, immutable')

    // --- The same address on the next visit: the cached copy is reused ---
    await page.reload()
    await expect(cover).toHaveAttribute('src', src)

    // --- A new cover gets a new address, so the browser fetches it fresh ---
    await page.goto(`/tracks/${id}/edit`)
    await setCover(page)
    await page.goto('/')
    await expect(cover).toHaveAttribute('src', /^\/api\/covers\/tracks\//)
    expect(await cover.getAttribute('src')).not.toBe(src)

    // --- Only the owner: another user gets 404, a visitor without session 401 ---
    const other = await (await browser.newContext()).newPage()
    expect((await other.request.get(src)).status()).toBe(401)
    await signUp(other)
    expect((await other.request.get(src)).status()).toBe(404)
  })
})
