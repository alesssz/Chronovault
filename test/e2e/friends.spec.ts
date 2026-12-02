/**
 * End-to-end, the owner's Friends page: inviting a friend gives a link to send, which the row keeps
 * to copy again; once a listener accepts it, a dot on "Friends" and the row, first in the list, show
 * the account's address with Approve and Refuse; approving makes the friend joined. Refusing leaves
 * the friend without a link, and New link makes one; renaming and removing. The listener's side goes
 * through the API, as their pages do not exist yet (listener.spec.ts covers the rules).
 */
import { expect, test, type Browser, type BrowserContext, type Page } from './fixtures'
import { signUp, waitForHydration } from './helpers'

/** The contexts a test opened, closed after it. */
let opened: BrowserContext[] = []
test.afterEach(async () => {
  await Promise.all(opened.map(context => context.close()))
  opened = []
})

/** A listener, signed up in a browser of their own, accepts the invitation with that code; their email. */
async function accept(browser: Browser, code: string): Promise<string> {
  const context = await browser.newContext()
  opened.push(context)
  const page = await context.newPage()
  const email = await signUp(page, { listener: true })
  expect((await page.request.post(`/api/invitations/${code}/accept`)).status()).toBe(204)
  return email
}

/** Invites a friend from the page; the code of the link the dialog shows, once it is closed. */
async function invite(page: Page, name: string): Promise<string> {
  // Called right after the page loads: a click before hydration opens nothing.
  await waitForHydration(page)
  await page.getByRole('button', { name: 'Invite a friend' }).first().click()
  await page.getByTestId('friend-name').fill(name)
  await page.getByRole('button', { name: 'Create link' }).click()
  const code = await linkCode(page, name)
  await page.getByRole('button', { name: 'Done' }).click()
  return code
}

/** The code in the link dialog for `name`, as it shows it. */
async function linkCode(page: Page, name: string): Promise<string> {
  await expect(page.getByRole('dialog', { name: `A link for ${name}` })).toBeVisible()
  const link = await page.getByTestId('friend-link').inputValue()
  expect(link).toMatch(/\/invite\/[0-9a-f]{32}$/)
  return link.slice(-32)
}

/** The friend's row. */
function row(page: Page, name: string) {
  return page.getByRole('list', { name: 'Friends' }).getByRole('listitem').filter({ hasText: name })
}

test('an invited friend accepts, waits with their address, and the owner approves them', async ({ page, browser }) => {
  await signUp(page)
  await page.getByRole('link', { name: 'Friends' }).click()
  await expect(page.getByRole('heading', { name: 'Friends', exact: true })).toBeVisible()
  await expect(page.getByTestId('friends-empty')).toBeVisible()

  const code = await invite(page, 'Marco')
  await expect(row(page, 'Marco')).toContainText('Invited')
  await expect(row(page, 'Marco')).toContainText('Link works until')
  // The link stays on the row until it is accepted.
  await expect(row(page, 'Marco').getByRole('button', { name: 'Copy link' })).toBeVisible()
  await invite(page, 'Anna')

  const email = await accept(browser, code)
  // Nothing waits until the owner looks again: here, a reload.
  const dot = page.getByTestId('section-dot-friends')
  await expect(dot).toHaveCount(0)
  await page.reload()
  await expect(dot).toBeVisible()
  await expect(page.getByRole('link', { name: 'Friends, waiting for approval' })).toBeVisible()

  // Waiting first, though Anna is newer, with the address that accepted.
  await expect(page.getByRole('list', { name: 'Friends' }).getByRole('listitem').first()).toContainText('Marco')
  await expect(row(page, 'Marco')).toContainText('Waiting for approval')
  await expect(row(page, 'Marco')).toContainText(email)
  await row(page, 'Marco').getByRole('button', { name: 'Approve' }).click()
  // Exact: the toast's live region repeats it for screen readers as "Notification Marco joined".
  await expect(page.getByText('Marco joined', { exact: true })).toBeVisible()
  await expect(row(page, 'Marco')).toContainText('Joined')
  await expect(row(page, 'Marco')).toContainText(email)
  await expect(dot).toHaveCount(0)
})

test('refused, a friend has no link until a new one; renaming and removing', async ({ page, browser }) => {
  await signUp(page)
  await page.goto('/friends')
  const code = await invite(page, 'Anna')
  const stranger = await accept(browser, code)
  await page.reload()

  await row(page, 'Anna').getByRole('button', { name: 'Refuse' }).click()
  await expect(page.getByRole('dialog', { name: `Refuse ${stranger}?` })).toBeVisible()
  await page.getByRole('dialog').getByRole('button', { name: 'Refuse' }).click()
  await expect(row(page, 'Anna')).toContainText('No link')
  await expect(row(page, 'Anna')).not.toContainText(stranger)

  // A new link, unlike the spent one.
  await row(page, 'Anna').getByRole('button', { name: 'New link' }).click()
  expect(await linkCode(page, 'Anna')).not.toBe(code)
  await page.getByRole('button', { name: 'Done' }).click()
  await expect(row(page, 'Anna')).toContainText('Invited')

  await row(page, 'Anna').getByRole('button', { name: 'Actions for Anna' }).click()
  await page.getByRole('menuitem', { name: 'Rename' }).click()
  await page.getByTestId('friend-name').fill('Anna B.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(row(page, 'Anna B.')).toBeVisible()

  await row(page, 'Anna B.').getByRole('button', { name: 'Actions for Anna B.' }).click()
  await page.getByRole('menuitem', { name: 'Remove' }).click()
  await page.getByRole('dialog', { name: 'Remove Anna B.?' }).getByRole('button', { name: 'Remove' }).click()
  await expect(page.getByTestId('friends-empty')).toBeVisible()
  // Gone on the server too.
  await page.reload()
  await expect(page.getByTestId('friends-empty')).toBeVisible()
})
