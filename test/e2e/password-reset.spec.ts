/**
 * End-to-end: "Forgot password?" sends an email whose link, opened in another
 * browser, lets the user choose a new password; the old one stops working,
 * the link works once, and a broken link offers a new one. Signed in with the
 * password, the page takes no new password but emails the link. Both messages
 * look like the forms they stand in for, and the address stays on one line.
 * The email is read from the local Auth's mail catcher (Mailpit).
 */
import type { APIRequestContext } from '@playwright/test'
import { expect, test, type Locator } from './fixtures'
import { TEST_PASSWORD, emailedLink, signIn, signUp } from './helpers'

/** The link of the reset email last sent to `email`, once it has arrived (supabase/templates/recovery.html). */
function resetLink(request: APIRequestContext, email: string): Promise<string> {
  return emailedLink(request, email, 'Reset your Chronovault password')
}

/** The computed font size of an element, e.g. `20px`. */
async function fontSize(locator: Locator): Promise<string> {
  return locator.evaluate(el => getComputedStyle(el).fontSize)
}

test.describe('password reset', () => {
  test('a forgotten password is replaced through the emailed link, opened in another browser', async ({ page, browser, request }) => {
    const email = await signUp(page)
    await page.getByRole('button', { name: 'Account' }).click()
    await page.getByRole('button', { name: 'Sign out' }).click()
    await expect(page).toHaveURL(/\/login/)

    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await expect(page.getByText('Reset your password')).toBeVisible()
    // The size the messages below must match.
    const formTitleSize = await fontSize(page.getByText('Reset your password'))
    await page.getByRole('textbox', { name: 'Email' }).fill(email)
    await page.getByRole('button', { name: 'Send link' }).click()
    const sent = page.getByRole('heading', { name: 'Check your email' })
    await expect(sent).toBeVisible()
    await expect(page.getByText(`If an account exists for ${email}`)).toBeVisible()
    // A form title's size, and the address never split at its hyphen ("e2e-…"): each of its
    // two pieces, the name and "@domain", on one line.
    expect(await fontSize(sent)).toBe(formTitleSize)
    const address = page.getByTestId('email-sent-address')
    await expect(address).toHaveText(`${email},`)
    expect(await address.evaluate((el) => {
      const line = Number.parseFloat(getComputedStyle(el).lineHeight)
      return [...el.children].every(piece => piece.getBoundingClientRect().height <= line * 1.2)
    })).toBe(true)

    const link = await resetLink(request, email)
    expect(link).toMatch(/\/reset-password\?token_hash=.+&type=recovery$/)

    // Another browser: no cookies, nothing left by the request above (a phone opening the email).
    const phone = await (await browser.newContext()).newPage()
    await phone.goto(link)
    await expect(phone.getByText('Choose a new password')).toBeVisible()
    // The used token leaves the address bar: a reload does not try it again.
    await expect(phone).toHaveURL(/\/reset-password$/)
    // The rules Supabase holds it to, ticked as it is typed: a weak one is not sent.
    const rules = phone.getByTestId('password-rules')
    const password = phone.locator('input[name="password"]')
    const confirm = phone.locator('input[name="confirm"]')
    await password.fill('password1234')
    await expect(rules.getByRole('listitem').filter({ hasText: 'Uppercase' })).toHaveAttribute('data-met', 'false')
    // How hard it is to guess, the line under the input: a hint, which stops nothing by itself.
    await expect(phone.getByTestId('password-strength')).toHaveAttribute('data-level', 'weak')
    await expect(rules.getByRole('listitem').filter({ hasText: 'Number' })).toHaveAttribute('data-met', 'true')
    await confirm.fill('password1234')
    await phone.getByRole('button', { name: 'Save password' }).click()
    await expect(phone.getByText('Meet every rule above')).toBeVisible()
    // Strong, but typed differently the second time.
    await password.fill('Password-new-456')
    // Every rule met: the list folds into one line, which names the strength.
    await expect(rules).toHaveCount(0)
    await expect(phone.getByTestId('password-summary')).toContainText('All requirements met')
    await expect(phone.getByTestId('password-summary')).toContainText(/Weak|Fair|Strong/)
    await phone.getByRole('button', { name: 'Save password' }).click()
    await expect(phone.getByText('The two passwords differ')).toBeVisible()
    await confirm.fill('Password-new-456')
    await phone.getByRole('button', { name: 'Save password' }).click()
    await expect(phone.getByRole('heading', { name: 'Your library', exact: true })).toBeVisible()

    // The link works once.
    const again = await (await browser.newContext()).newPage()
    await again.goto(link)
    const expired = again.getByRole('heading', { name: 'This link no longer works' })
    await expect(expired).toBeVisible()
    expect(await fontSize(expired)).toBe(formTitleSize)

    // Back in the first browser: the old password is refused, the new one signs in.
    await page.getByRole('button', { name: 'Back to sign in' }).click()
    await page.getByRole('textbox', { name: 'Email' }).fill(email)
    await page.locator('input[name="password"]').fill(TEST_PASSWORD)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Sign-in failed').first()).toBeVisible()
    await signIn(page, email, 'Password-new-456')
  })

  test('signed in with the password, the page emails a link instead of taking a new password', async ({ page, request }) => {
    const email = await signUp(page)
    await page.goto('/reset-password')
    await expect(page.getByRole('heading', { name: 'A new password takes an emailed link' })).toBeVisible()
    await expect(page.getByText(`sent to ${email}`)).toBeVisible()
    await expect(page.locator('input[name="password"]')).toHaveCount(0)

    await page.getByRole('button', { name: 'Email me a link' }).click()
    await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
    expect(await resetLink(request, email)).toMatch(/\/reset-password\?token_hash=.+&type=recovery$/)
  })

  test('a broken link offers a new one', async ({ page }) => {
    await page.goto('/reset-password?token_hash=not-a-token&type=recovery')
    await expect(page.getByRole('heading', { name: 'This link no longer works' })).toBeVisible()
    await page.getByRole('link', { name: 'Get a new link' }).click()
    await expect(page).toHaveURL(/\/login\?forgot/)
    await expect(page.getByText('Reset your password')).toBeVisible()
  })
})
