/**
 * End-to-end, the friend's side of an invitation: the invitation page greets them by the name the
 * owner gave them; an email and a password make their account once the emailed link, opened on
 * another device, confirms the address, and the link brings them back to the invitation, while
 * an address that has an account already is told to sign in, its account unchanged and no email
 * sent; signing
 * in from it comes back to it and accepts it, and the friend lands on
 * Shared with me, waiting for approval, with none of the owner's pages, and their profile names
 * who invited them; once the owner approves
 * on the Friends page, nothing shared yet. A spent link, an unknown or malformed one, and an
 * owner's session each say so; an account no invitation reached has nothing shared.
 *
 * Google's screens cannot run here (the e2e server has no Google provider): the friend's account
 * is made the way Google would make it, a new listener, and signed in with its password.
 */
import { expect, test, type Browser, type Page } from './fixtures'
import { TEST_PASSWORD, createAccount, emailSubjects, emailedLink, fillSignIn, inviteFriend, signUp, testEmail } from './helpers'

/** A browser of its own, signed in as nobody. */
async function visitor(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage()
}

test('a friend opens the invitation, signs in from it, waits for approval and is approved', async ({ page, browser }) => {
  // The owner's name, until they choose one: their email before the @.
  const ownerName = (await signUp(page)).split('@')[0]!
  const { invitationCode: code } = await inviteFriend(page, 'Marco')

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
  const { invitationCode: code } = await inviteFriend(page, 'Anna')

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

test('a friend joins with an email and a password, confirmed from the email on another device', async ({ page, browser, request }) => {
  await signUp(page)
  const invited = await inviteFriend(page, 'Lea')

  // The invitation's own form: the account is made, waiting for its address to be confirmed.
  const friend = await visitor(browser)
  await friend.goto(`/invite/${invited.invitationCode}`)
  const email = testEmail({ confirm: true })
  const form = friend.getByTestId('invitation-account-form')
  await form.getByRole('textbox', { name: 'Email' }).fill(email)
  // A password holding a piece of the address is refused, whatever its case.
  await form.locator('input[name="password"]').fill('Listener-Confirm-2026')
  await expect(form.getByTestId('password-rules').getByRole('listitem').filter({ hasText: 'Not your name or email' })).toHaveAttribute('data-met', 'false')
  await form.locator('input[name="password"]').fill(TEST_PASSWORD)
  // The rules of a new password, all met (password-reset.spec.ts tries a weak one and a mismatch).
  await expect(form.getByTestId('password-summary')).toContainText('All requirements met')
  await form.locator('input[name="confirm"]').fill(TEST_PASSWORD)
  await form.getByRole('button', { name: 'Create account' }).click()
  await expect(friend.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  await expect(friend.getByTestId('email-sent-address')).toHaveText(`${email}.`)

  // Not confirmed yet: the password does not open it.
  const early = await visitor(browser)
  await fillSignIn(early, email, TEST_PASSWORD)
  await expect(early.getByText('Email not confirmed', { exact: true })).toBeVisible()

  // The email's link, opened on another device: confirmed, back to the invitation, accepted.
  const link = await emailedLink(request, email, 'Confirm your email for Chronovault')
  expect(link).toMatch(new RegExp(`/confirm\\?token_hash=[^&]+&type=email&invitation=${invited.invitationCode}$`))
  const phone = await visitor(browser)
  await phone.goto(link)
  await expect(phone.getByTestId('shared-waiting')).toContainText(email)
  await expect(phone).toHaveURL(/\/shared$/)

  // Used once: opened again, it says so and leads back to the invitation.
  const again = await visitor(browser)
  await again.goto(link)
  await expect(again.getByTestId('confirm-failed')).toContainText('used already')
  await expect(again.getByRole('link', { name: 'Back to the invitation' })).toHaveAttribute('href', `/invite/${invited.invitationCode}`)

  // Approved: out and back in with the password, on Shared with me with nothing yet.
  expect((await page.request.post(`/api/friends/${invited.id}/approve`)).status()).toBe(200)
  await phone.getByRole('button', { name: 'Account' }).click()
  await phone.getByRole('button', { name: 'Sign out' }).click()
  await expect(phone).toHaveURL(/\/login/)
  await fillSignIn(phone, email, TEST_PASSWORD)
  await expect(phone.getByTestId('shared-empty')).toBeVisible()

  // A forgotten password reaches them too.
  await phone.getByRole('button', { name: 'Account' }).click()
  await phone.getByRole('button', { name: 'Sign out' }).click()
  await phone.getByRole('button', { name: 'Forgot password?' }).click()
  await phone.getByRole('textbox', { name: 'Email' }).fill(email)
  await phone.getByRole('button', { name: 'Send link' }).click()
  expect(await emailedLink(request, email, 'Reset your Chronovault password')).toMatch(/\/reset-password\?token_hash=/)
})

test('an address with an account already is told to sign in: no email, the same password; Sign in accepts', async ({ page, browser, request }) => {
  await signUp(page)
  const invited = await inviteFriend(page, 'Sara')

  // A friend with an account of their own (from another owner's invitation, or Google's).
  const friend = await visitor(browser)
  const email = testEmail({ listener: true })
  await createAccount(friend, email)
  const emailsBefore = await emailSubjects(request, email)

  // The invitation's form with that address and another password: Supabase refuses it, and the
  // page says to sign in instead.
  await friend.goto(`/invite/${invited.invitationCode}`)
  const form = friend.getByTestId('invitation-account-form')
  await form.getByRole('textbox', { name: 'Email' }).fill(email)
  await form.locator('input[name="password"]').fill('Another-password-456')
  await form.locator('input[name="confirm"]').fill('Another-password-456')
  const signUpAnswer = friend.waitForResponse(response => new URL(response.url()).pathname === '/auth/v1/signup')
  await form.getByRole('button', { name: 'Create account' }).click()
  const answer = await signUpAnswer
  expect(answer.status()).toBe(422)
  expect((await answer.json() as { code?: string }).code).toBe('user_already_exists')
  const told = friend.getByTestId('invitation-registered')
  await expect(told).toContainText('This address has an account already')
  await expect(told).toContainText(email)
  // Auth sends its email within the request: none came.
  expect(await emailSubjects(request, email)).toEqual(emailsBefore)

  // The password stays the account's own.
  const other = await visitor(browser)
  await fillSignIn(other, email, 'Another-password-456')
  await expect(other.getByText('Invalid login credentials', { exact: true })).toBeVisible()

  // Sign in, from the notice: back to the invitation, accepted.
  await told.getByRole('button', { name: 'Sign in' }).click()
  await expect(friend).toHaveURL(/\/login$/)
  await fillSignIn(friend, email, TEST_PASSWORD)
  await expect(friend.getByTestId('shared-waiting')).toContainText(email)
  expect((await (await page.request.get('/api/friends')).json() as { id: string, accountEmail: string | null }[])
    .find(row => row.id === invited.id)?.accountEmail).toBe(email)
})
