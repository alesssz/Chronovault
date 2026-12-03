/**
 * End-to-end, the friend's side of an invitation: the invitation page greets them by the name the
 * owner gave them; signing in from it comes back to it and accepts it, and the friend lands on
 * Shared with me, waiting for approval, with none of the owner's pages, and their profile names
 * who invited them; once the owner approves
 * on the Friends page, nothing shared yet. A spent link, an unknown or malformed one, and an
 * owner's session each say so; an account no invitation reached has nothing shared.
 *
 * Google's screens cannot run here (the e2e server has no Google provider): the friend's account
 * is made the way Google would make it, a new listener, and signed in with its password.
 */
import { expect, test, type Browser, type BrowserContext, type Page } from './fixtures'
import { TEST_PASSWORD, createAccount, fillSignIn, signUp, testEmail } from './helpers'
import type { Friend } from '../../shared/types/friend'

/** The owner invites a friend through the API; the code of their link. */
async function invite(owner: Page, name: string): Promise<string> {
  const response = await owner.request.post('/api/friends', { data: { name } })
  expect(response.status()).toBe(201)
  return (await response.json() as Friend).invitationCode!
}

/** The contexts a test opened, closed after it. */
let opened: BrowserContext[] = []
test.afterEach(async () => {
  await Promise.all(opened.map(context => context.close()))
  opened = []
})

/** A browser of its own, signed in as nobody. */
async function visitor(browser: Browser): Promise<Page> {
  const context = await browser.newContext()
  opened.push(context)
  return context.newPage()
}

test('a friend opens the invitation, signs in from it, waits for approval and is approved', async ({ page, browser }) => {
  // The owner's name, until they choose one: their email before the @.
  const ownerName = (await signUp(page)).split('@')[0]!
  const code = await invite(page, 'Marco')

  // The invitation, before sign-in: the friend's name, and a way in.
  const friend = await visitor(browser)
  await friend.goto(`/invite/${code}`)
  await expect(friend.getByRole('heading', { name: 'Marco, you have music waiting' })).toBeVisible()
  await expect(friend.getByTestId('invitation')).toContainText(`${ownerName} invited you`)

  // Their account exists (Google makes it in production): Sign in leaves the page and comes back to it.
  const email = testEmail({ listener: true })
  await createAccount(friend, email)
  await friend.getByRole('button', { name: 'Sign in' }).click()
  await expect(friend).toHaveURL(/\/login$/)
  await fillSignIn(friend, email, TEST_PASSWORD)

  // Accepted: Shared with me, waiting, naming the address the owner will see.
  await expect(friend.getByTestId('shared-waiting')).toContainText(email)
  await expect(friend).toHaveURL(/\/shared$/)
  // None of the owner's pages, nor their header: each leads back here.
  await expect(friend.getByRole('navigation', { name: 'Sections' })).toHaveCount(0)
  for (const path of ['/', '/playlists', '/versions', '/friends', '/stats', '/tracks/new']) {
    await friend.goto(path)
    await expect(friend.getByRole('heading', { name: 'Shared with me' }), path).toBeVisible()
    expect(new URL(friend.url()).pathname, path).toBe('/shared')
  }

  // Their profile: who invited them, waiting; no name or photo of their own to change.
  await friend.getByRole('button', { name: 'Account' }).click()
  await friend.getByRole('link', { name: 'Profile' }).click()
  const invitedBy = friend.getByRole('list', { name: 'Invited by' })
  await expect(invitedBy).toContainText(ownerName)
  await expect(invitedBy).toContainText('Waiting for approval')
  await expect(friend.getByRole('button', { name: 'Edit profile' })).toHaveCount(0)
  await expect(friend.getByRole('button', { name: 'Change photo' })).toHaveCount(0)
  await expect(friend.getByRole('tab', { name: 'As a friend' })).toHaveCount(0)
  await friend.getByRole('link', { name: 'Back to Shared with me' }).click()

  // The link is spent: opened again, by anyone, it says it no longer works.
  const other = await visitor(browser)
  await other.goto(`/invite/${code}`)
  await expect(other.getByTestId('invitation-gone')).toContainText('This invitation no longer works')

  // The owner approves on the Friends page; the friend's page, read again, has nothing shared yet.
  await page.goto('/friends')
  const row = page.getByRole('list', { name: 'Friends' }).getByRole('listitem').filter({ hasText: 'Marco' })
  await row.getByRole('button', { name: 'Approve' }).click()
  await expect(row).toContainText('Joined')
  await friend.reload()
  await expect(friend.getByTestId('shared-empty')).toContainText('Nothing has been shared with you yet')

  // An owner on Shared with me goes to their library.
  await page.goto('/shared')
  await expect(page.getByRole('heading', { name: 'Your library', exact: true })).toBeVisible()
})

test('unknown links and an owner\'s session say so; a stranger has nothing shared', async ({ page, browser }) => {
  await signUp(page)
  const code = await invite(page, 'Anna')

  // The owner opening their own link: it is for a friend, and stays unspent.
  await page.goto(`/invite/${code}`)
  await expect(page.getByTestId('invitation-owner')).toContainText('This invitation is for a friend')
  const guest = await visitor(browser)
  await guest.goto(`/invite/${code}`)
  await expect(guest.getByRole('heading', { name: 'Anna, you have music waiting' })).toBeVisible()

  // A code nobody made, and one that is not a code.
  for (const wrong of ['0123456789abcdef0123456789abcdef', 'not-a-code']) {
    await guest.goto(`/invite/${wrong}`)
    await expect(guest.getByTestId('invitation-gone'), wrong).toBeVisible()
  }

  // Someone who signed in without an invitation (anyone with a Google account can): a listener with nothing.
  const stranger = await visitor(browser)
  await signUp(stranger, { listener: true })
  await expect(stranger.getByTestId('shared-empty')).toBeVisible()
})
