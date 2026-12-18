/**
 * End-to-end, sending to a friend: the owner sends a private track from its menu, a private
 * playlist from its page and a group of versions to a friend who joined (one only invited can
 * receive nothing yet); the friend finds all three on Shared with me under the owner's name,
 * opens the private track on its share page (no Download), Back to Shared with me, and votes on
 * the group; the Friends page counts what Marco was sent, and its Sent tab lists each item with
 * its friends; "Sent to them" lists them, Unsend takes the playlist back, and its page answers 404
 * to the friend again. And the links a friend may pass on: an unlisted track, playlist and group,
 * and an unlisted track of a playlist sent, private or not, copied from Shared with me and the
 * share pages, open for a visitor without an account; a private item or track has no button, nor
 * has the visitor. A friend who starts a playlist sent to them and goes back to Shared with me
 * keeps listening, the player bar there too; opening a track sent alone leaves the music on until
 * that track's Play.
 */
import { expect, test, type Page } from './fixtures'
import { createPlaylist, createTrack, inviteFriend, joinedFriend, listTracks, signUp, updateTrack, waitForHydration } from './helpers'
import type { Friend } from '../../shared/types/friend'

test('a friend gets what was sent, private or not, until it is taken back', async ({ page, browser }) => {
  test.setTimeout(150_000)
  const ownerEmail = await signUp(page)
  for (const title of ['Secret song', 'Secret song, take 2']) await createTrack(page, title)
  const tracks = await listTracks(page)
  const secret = tracks.find(track => track.title === 'Secret song')!
  expect(secret.visibility).toBe('private')
  const list = await createPlaylist(page, { title: 'Night drive', trackIds: [secret.id] })
  const group = await createPlaylist(page, { title: 'Secret song', trackIds: tracks.map(track => track.id), purpose: 'versions' })

  const friend = await joinedFriend(page, browser, 'Marco')
  // Invited only: listed, but nothing can be sent to them yet.
  await inviteFriend(page, 'Mia')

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

test('a friend passes on the links of what they were sent, where they work for anyone', async ({ page, browser }) => {
  test.setTimeout(150_000)
  await signUp(page)
  const open = await createTrack(page, 'Open song')
  await updateTrack(page, open, { visibility: 'unlisted' })
  const secret = await createTrack(page, 'Secret song')
  const trackIds = [open, secret]
  const openList = await createPlaylist(page, { title: 'Open list', visibility: 'unlisted', trackIds })
  const secretList = await createPlaylist(page, { title: 'Secret list', trackIds })
  const group = await createPlaylist(page, { title: 'Open takes', visibility: 'unlisted', trackIds, purpose: 'versions' })
  const friend = await joinedFriend(page, browser, 'Marco')
  const [marco] = await (await page.request.get('/api/friends')).json() as Friend[]
  for (const item of [{ trackId: open }, { trackId: secret }, { playlistId: openList }, { playlistId: secretList }, { playlistId: group }]) {
    expect((await page.request.post('/api/friends/items', { data: { friendIds: [marco!.id], ...item } })).status()).toBe(201)
  }

  await friend.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  /** Every share button of the friend's page, and the one of that name. */
  const buttons = (on: Page = friend) => on.getByTestId('friend-share')
  const button = (name: string) => friend.getByRole('button', { name, exact: true })
  /** Presses it, and waits for the link of that page on the clipboard (emptied first: many copy the same one). */
  async function expectCopies(name: string, path: string) {
    await friend.evaluate(() => navigator.clipboard.writeText(''))
    await button(name).click()
    await expect.poll(() => friend.evaluate(() => navigator.clipboard.readText())).toBe(new URL(path, friend.url()).href)
  }

  // --- Shared with me: the three that are not private ---
  await friend.goto('/shared')
  await expect(friend.getByTestId('shared-item')).toHaveCount(5)
  await expect(buttons()).toHaveCount(3)
  await expectCopies('Copy share link of Open song', `/t/${open}`)
  await expectCopies('Copy share link of Open list', `/p/${openList}`)
  await expectCopies('Copy share link of Open takes', `/p/${group}`)
  // The button is beside the row's link, not part of it.
  await expect(friend).toHaveURL(/\/shared$/)

  // --- A track's page ---
  await friend.goto(`/t/${open}`)
  await expectCopies('Copy share link', `/t/${open}`)
  await friend.goto(`/t/${secret}`)
  await expect(friend.getByTestId('player-toggle')).toBeVisible()
  await expect(buttons()).toHaveCount(0)

  // --- A playlist's page: the whole of it, and its unlisted track ---
  await friend.goto(`/p/${openList}`)
  await waitForHydration(friend)
  await expect(buttons()).toHaveCount(2)
  await expectCopies('Copy share link', `/p/${openList}`)
  await expectCopies('Copy share link of Open song', `/t/${open}`)
  // A private playlist: its unlisted track alone.
  await friend.goto(`/p/${secretList}`)
  await waitForHydration(friend)
  await expect(buttons()).toHaveCount(1)
  await expectCopies('Copy share link of Open song', `/t/${open}`)
  // A group of versions: the whole of it, its rows having the hearts.
  await friend.goto(`/p/${group}`)
  await waitForHydration(friend)
  await expect(friend.getByTestId('version-pick')).toHaveCount(2)
  await expect(buttons()).toHaveCount(1)
  await expectCopies('Copy share link', `/p/${group}`)

  // --- Whoever gets the links, without an account: they open, with nothing to share them by ---
  const visitor = await (await browser.newContext()).newPage()
  await visitor.goto(`/t/${open}`)
  await expect(visitor.getByTestId('player-toggle')).toBeVisible()
  await expect(buttons(visitor)).toHaveCount(0)
  for (const id of [openList, group]) {
    await visitor.goto(`/p/${id}`)
    await waitForHydration(visitor)
    await expect(visitor.getByTestId('shared-playlist-track')).toHaveCount(2)
    await expect(buttons(visitor)).toHaveCount(0)
  }
})

test('a friend goes back to Shared with me and keeps listening', async ({ page, browser }) => {
  test.setTimeout(90_000)
  await signUp(page)
  // Long enough to be still playing after the way back.
  const track = await createTrack(page, 'Long drive', { seconds: 30 })
  const single = await createTrack(page, 'Short note')
  const list = await createPlaylist(page, { title: 'Road trip', trackIds: [track] })
  const friend = await joinedFriend(page, browser, 'Marco')
  const friends = await (await page.request.get('/api/friends')).json() as Friend[]
  const marco = friends.find(f => f.name === 'Marco')!
  expect((await page.request.post('/api/friends/items', { data: { friendIds: [marco.id], playlistId: list } })).status()).toBe(201)
  expect((await page.request.post('/api/friends/items', { data: { friendIds: [marco.id], trackId: single } })).status()).toBe(201)

  await friend.goto('/shared')
  await friend.getByTestId('shared-item').filter({ hasText: 'Road trip' }).click()
  await expect(friend).toHaveURL(new RegExp(`/p/${list}$`))
  await waitForHydration(friend)
  await friend.getByTestId('shared-play').click()
  const bar = friend.getByTestId('player-bar')
  await expect(bar.getByTestId('player-title')).toHaveText('Long drive')
  await expect(friend.getByTestId('shared-play')).toHaveAccessibleName('Pause')

  // Back: the music goes on, its bar on Shared with me, the time still moving.
  await friend.getByRole('button', { name: 'Back', exact: true }).click()
  await expect(friend).toHaveURL(/\/shared$/)
  await expect(bar.getByTestId('player-title')).toHaveText('Long drive')
  await expect(bar.getByRole('button', { name: 'Pause' }).first()).toBeVisible()
  const elapsed = await bar.getByTestId('player-elapsed').innerText()
  await expect(bar.getByTestId('player-elapsed')).not.toHaveText(elapsed)

  // Their profile has the bar too.
  await friend.getByRole('button', { name: 'Account' }).click()
  await friend.getByRole('link', { name: 'Profile', exact: true }).click()
  await expect(friend).toHaveURL(/\/profile$/)
  await expect(bar.getByTestId('player-title')).toHaveText('Long drive')

  // A track sent alone: its page leaves the music on, in the bar, until its own Play. Through the
  // app's links: loading a page anew starts the player afresh.
  await friend.getByRole('link', { name: 'Chronovault home' }).click()
  await expect(friend).toHaveURL(/\/shared$/)
  await friend.getByTestId('shared-item').filter({ hasText: 'Short note' }).click()
  await expect(friend).toHaveURL(new RegExp(`/t/${single}$`))
  await waitForHydration(friend)
  await expect(bar.getByTestId('player-title')).toHaveText('Long drive')
  const play = friend.getByTestId('shared-expanded-bar').getByTestId('player-toggle')
  await expect(play).toHaveAccessibleName('Play')
  await play.click()
  await expect(play).toHaveAccessibleName('Pause')
  // The page's track plays: the page is its player, so the bar goes.
  await expect(bar).toHaveCount(0)
})
