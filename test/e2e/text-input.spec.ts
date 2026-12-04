/**
 * End-to-end, a NUL character (U+0000) in any text the API takes is a client error (400), never
 * a server error: Postgres cannot store it in a text or jsonb column, so a NUL the schemas let
 * through would reach the database and come back as a 500 (logged as an internal error).
 * An anonymous visitor could do that at will through a vote's comment: that vote is checked next
 * to the same vote with a plain comment, accepted, so the 400 can only come from the NUL.
 */
import { expect, test } from './fixtures'
import { createPlaylist, listTracks, seedLibrary, signUp } from './helpers'

/** A text with a NUL character in the middle. */
const WITH_NUL = 'before\u0000after'

test.describe('text with a NUL character', () => {
  test('is refused with 400 everywhere text comes in, signed in or not', async ({ page, browser }) => {
    await signUp(page)
    await seedLibrary(page, 2)

    const [first, second] = await listTracks(page)
    // A shared group of the two, for the visitor below: it must exist, or the vote's 400 below
    // could come from an address with no group in it (`undefined`) instead of the NUL.
    const group = await createPlaylist(page, { title: 'Versions', purpose: 'versions', visibility: 'unlisted', trackIds: [first!.id, second!.id] })

    // Every place the owner sends text, each answered with its status.
    const send = async (method: string, url: string, data: unknown) => (await page.request.fetch(url, { method, data })).status()
    const [genre] = await (await page.request.get('/api/genres')).json() as { id: string }[]
    const owner = {
      title: await send('PATCH', `/api/tracks/${first!.id}`, { title: WITH_NUL }),
      lyrics: await send('PATCH', `/api/tracks/${first!.id}`, { lyrics: WITH_NUL }),
      synced: await send('PATCH', `/api/tracks/${first!.id}`, { lyricsSynced: [{ time: 1, text: WITH_NUL }] }),
      playlist: await send('POST', '/api/playlists', { title: WITH_NUL }),
      subgenre: await send('POST', `/api/genres/${genre!.id}/subgenres`, { name: WITH_NUL }),
    }
    expect(owner).toEqual({ title: 400, lyrics: 400, synced: 400, playlist: 400, subgenre: 400 })

    // An anonymous visitor's API client (no session): the vote with a NUL in its comment…
    const visitor = (await browser.newContext()).request
    const vote = await visitor.put(`/api/shared/playlists/${group}/vote`, {
      data: { voterId: crypto.randomUUID(), trackId: first!.id, comment: WITH_NUL },
    })
    expect(vote.status()).toBe(400)
    // …and the same vote with a plain comment, accepted: the 400 came from the NUL alone.
    const control = await visitor.put(`/api/shared/playlists/${group}/vote`, {
      data: { voterId: crypto.randomUUID(), trackId: first!.id, comment: 'before after' },
    })
    expect(control.status()).toBe(200)
  })
})
