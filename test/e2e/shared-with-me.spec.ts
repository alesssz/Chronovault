/**
 * End-to-end, sending to a friend: the owner sends a private track from its menu, a private
 * playlist from its page and a group of versions to a friend who joined (one only invited can
 * receive nothing yet); the friend finds all three on Shared with me under the owner's name,
 * opens the private track on its share page (no Download), Back to Shared with me, and votes on
 * the group; the Friends page counts what Marco was sent, and its Sent tab lists each item with
 * its friends; "Sent to them" lists them, Unsend takes the playlist back, and its page answers 404
 * to the friend again.
 */
import { expect, test, type Browser, type BrowserContext, type Page } from './fixtures'
import { signUp, uploadTrack, waitForHydration } from './helpers'
import type { Friend } from '../../shared/types/friend'

/** The contexts a test opened, closed after it. */
let opened: BrowserContext[] = []
test.afterEach(async () => {
  await Promise.all(opened.map(context => context.close()))
  opened = []
})

/** A friend of the owner who joined: invited, accepted by a new listener, approved. Their page. */
async function joinedFriend(owner: Page, browser: Browser, name: string): Promise<Page> {
  const invited = await (await owner.request.post('/api/friends', { data: { name } })).json() as Friend
  const context = await browser.newContext()
  opened.push(context)
  const friend = await context.newPage()
  await signUp(friend, { listener: true })
  expect((await friend.request.post(`/api/invitations/${invited.invitationCode}/accept`)).status()).toBe(204)
  expect((await owner.request.post(`/api/friends/${invited.id}/approve`)).status()).toBe(200)
  return friend
}

/** A new playlist of the owner's, with these tracks; its id. */
async function playlist(owner: Page, title: string, trackIds: string[], purpose: 'playlist' | 'versions' = 'playlist'): Promise<string> {
  const response = await owner.request.post('/api/playlists', { data: { title, trackIds, purpose } })
  return (await response.json() as { id: string }).id
}

test('a friend gets what was sent, private or not, until it is taken back', async ({ page, browser }) => {
  test.setTimeout(150_000)
  const ownerEmail = await signUp(page)
  for (const title of ['Secret song', 'Secret song, take 2']) await uploadTrack(page, title)
  const tracks = await (await page.request.get('/api/tracks')).json() as { id: string, title: string, visibility: string }[]
  const secret = tracks.find(track => track.title === 'Secret song')!
  expect(secret.visibility).toBe('private')
  const list = await playlist(page, 'Night drive', [secret.id])
  const group = await playlist(page, 'Secret song', tracks.map(track => track.id), 'versions')

  const friend = await joinedFriend(page, browser, 'Marco')
  // Invited only: listed, but nothing can be sent to them yet.
  await page.request.post('/api/friends', { data: { name: 'Mia' } })

  // --- The private track, from its menu in the library ---
  await page.goto('/')
  await page.getByRole('button', { name: 'Actions for Secret song', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Send to…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Send “Secret song”' })
  await expect(dialog.getByRole('listitem').filter({ hasText: 'Mia' })).toContainText('Can receive things once they join')
  await expect(dialog.getByTestId('send-confirm')).toBeDisabled()
  await dialog.getByRole('checkbox', { name: 'Marco' }).check()
  await dialog.getByTestId('send-confirm').click()
  await expect(page.getByText('Sent to Marco').first()).toBeVisible()

  // --- The private playlist, from its page; the group through the API ---
  await page.goto(`/playlists/${list}`)
  await page.getByTestId('playlist-send').click()
  await page.getByRole('dialog', { name: 'Send “Night drive”' }).getByRole('checkbox', { name: 'Marco' }).check()
  await page.getByTestId('send-confirm').click()
  await expect(page.getByText('Sent to Marco').first()).toBeVisible()
  const friends = await (await page.request.get('/api/friends')).json() as Friend[]
  const marco = friends.find(f => f.name === 'Marco')!
  expect((await page.request.post('/api/friends/items', { data: { friendIds: [marco.id], playlistId: group } })).status()).toBe(201)
  // Sent again: nothing changes.
  expect((await page.request.post('/api/friends/items', { data: { friendIds: [marco.id], playlistId: group } })).status()).toBe(201)

  // --- The friend: all three under the owner's name, newest first ---
  await friend.goto('/shared')
  const from = friend.getByRole('region', { name: `From ${ownerEmail.split('@')[0]}` })
  await expect(from.getByTestId('shared-item')).toHaveText([/Secret song.*Versions · 2 versions/, /Night drive.*Playlist · 1 track/, /Secret song/])

  // The private track opens on its share page, signed in, with nothing to download.
  await from.getByTestId('shared-item').last().click()
  await expect(friend).toHaveURL(new RegExp(`/t/${secret.id}$`))
  await expect(friend.getByRole('heading', { name: 'Secret song', level: 1 })).toBeVisible()
  await expect(friend.getByRole('button', { name: /Download/ })).toHaveCount(0)
  // Back, where the friend came from.
  await waitForHydration(friend)
  await friend.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(friend).toHaveURL(/\/shared$/)

  // The group takes the friend's vote.
  await friend.goto(`/p/${group}`)
  await waitForHydration(friend)
  await friend.getByRole('button', { name: 'Pick Secret song, take 2' }).click()
  await expect(friend.getByTestId('version-vote-saved')).toHaveText('Saved')

  // --- The owner: what Marco was sent, and Unsend ---
  await page.goto('/friends')
  // At a glance: the Sent tab lists each item with who has it, and Marco's row counts his.
  await page.getByRole('tab', { name: /Sent/ }).click()
  await expect(page.getByRole('list', { name: 'Sent' }).getByTestId('sent-item'))
    .toHaveText([/Secret song.*Versions · Marco/, /Night drive.*Playlist · Marco/, /Secret song.*Track · Marco/])
  await page.getByRole('tab', { name: 'Friends' }).click()
  const row = page.getByRole('list', { name: 'Friends' }).getByRole('listitem').filter({ hasText: 'Marco' })
  await expect(row.getByRole('button', { name: '3 sent to Marco' })).toBeVisible()
  await row.getByRole('button', { name: 'Actions for Marco' }).click()
  await page.getByRole('menuitem', { name: 'Sent to them' }).click()
  const sent = page.getByRole('dialog', { name: 'Sent to Marco' })
  await expect(sent.getByRole('listitem')).toHaveCount(3)
  await sent.getByRole('listitem').filter({ hasText: 'Night drive' }).getByRole('button', { name: 'Unsend' }).click()
  await expect(sent.getByRole('listitem')).toHaveCount(2)
  await sent.getByRole('button', { name: 'Close' }).click()
  await expect(row.getByRole('button', { name: '2 sent to Marco' })).toBeVisible()
  await page.getByRole('tab', { name: /Sent/ }).click()
  await expect(page.getByRole('list', { name: 'Sent' }).getByTestId('sent-item')).toHaveCount(2)

  // Unsent: the private playlist is missing for the friend again.
  const response = await friend.goto(`/p/${list}`)
  expect(response!.status()).toBe(404)
  await friend.goto('/shared')
  await expect(friend.getByTestId('shared-item')).toHaveCount(2)
})
