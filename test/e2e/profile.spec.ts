/**
 * End-to-end, the account's menu and the profile on the desktop layout (the phone's menu:
 * responsive.spec.ts). The picture in the header opens the menu, whose Edit profile opens the
 * profile: the name starts from the email; Edit profile saves a name, a tagline and a bio, kept
 * across a reload; a photo, cropped like a cover, goes to the public avatars bucket and shows in
 * the header, then is removed back to the default picture. The owner's view has the library's numbers,
 * the last uploads (one plays) and the account, the two cards one height; "As a friend" shows the
 * same profile without the numbers, and the invitation as a friend gets it, which a friend
 * opening a real invitation sees too.
 */
import { expect, test, type BrowserContext } from './fixtures'
import { TINY_PNG, signUp, uploadTrack } from './helpers'
import type { Friend } from '../../shared/types/friend'

/** The contexts a test opened, closed after it. */
let opened: BrowserContext[] = []
test.afterEach(async () => {
  await Promise.all(opened.map(context => context.close()))
  opened = []
})

test('the owner writes their profile, previews it as a friend, and a friend sees it', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const email = await signUp(page)
  await uploadTrack(page, 'Dragon of Albania')

  // The picture in the header opens the account's menu; Edit profile, the profile.
  const account = page.getByRole('banner').getByRole('button', { name: 'Account' })
  await account.click()
  const menu = page.getByTestId('account-menu')
  await expect(menu).toContainText(email)
  await menu.getByRole('link', { name: 'Edit profile' }).click()
  await expect(page).toHaveURL(/\/profile$/)
  await expect(menu).toBeHidden()

  // The owner's view: the name from the email, the numbers, the last upload, the account.
  await expect(page.getByTestId('profile-name')).toHaveText(email.split('@')[0]!)
  await expect(page.getByTestId('profile-stats')).toContainText('1 track')
  await expect(page.getByRole('list', { name: 'Latest uploads' })).toContainText('Dragon of Albania')
  await expect(page.getByText(email, { exact: true })).toBeVisible()
  await expect(page.getByTestId('profile-member-since')).toHaveText(/^[A-Z][a-z]+ \d{4}$/)
  // The two cards side by side are one height.
  const [uploads, details] = await Promise.all(['Latest uploads', 'Account'].map(title =>
    page.getByRole('heading', { name: title, exact: true }).locator('xpath=ancestor::*[@data-slot="root"][1]').boundingBox()))
  expect(Math.abs(uploads!.height - details!.height)).toBeLessThanOrEqual(1)
  // The last upload plays from there.
  await page.getByRole('button', { name: 'Play Dragon of Albania' }).click()
  await expect(page.getByTestId('player-title')).toHaveText('Dragon of Albania')

  // Edit profile: a name, a tagline and a bio, saved together and kept.
  await page.getByRole('button', { name: 'Edit profile' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Edit profile' })
  await dialog.getByTestId('profile-field-name').fill('Anna Rossi')
  await dialog.getByTestId('profile-field-tagline').fill('History in music')
  await dialog.getByTestId('profile-field-bio').fill('Songs about the stories history forgot.')
  await dialog.getByTestId('profile-save').click()
  await expect(dialog).toBeHidden()
  await page.reload()
  await expect(page.getByTestId('profile-name')).toHaveText('Anna Rossi')
  await expect(page.getByTestId('profile-tagline')).toHaveText('History in music')
  await expect(page.getByTestId('profile-bio')).toContainText('Songs about the stories history forgot.')

  // A photo, from the camera on the picture, cropped like a cover, at a public address; the header shows it.
  await page.getByRole('button', { name: 'Change photo' }).click()
  await dialog.getByTestId('profile-picture-input').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: TINY_PNG })
  await expect(page.getByRole('dialog', { name: 'Crop the photo' })).toBeVisible()
  await page.getByTestId('crop-confirm').click()
  await expect(page.getByText('Photo updated').first()).toBeVisible()
  // The photo is saved already: Cancel only closes, once the crop editor is gone.
  await expect(page.getByRole('dialog', { name: 'Crop the photo' })).toBeHidden()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toBeHidden()
  const picture = page.getByTestId('profile-picture').first().locator('img')
  await expect(picture).toHaveAttribute('src', /\/storage\/v1\/object\/public\/avatars\/[0-9a-f-]+\/[0-9a-f-]+\.webp$/)
  const photo = (await picture.getAttribute('src'))!
  await expect(account.locator('img')).toHaveAttribute('src', photo)

  // As a friend: the same profile without the numbers, and the invitation as a friend gets it.
  await page.getByRole('tab', { name: 'As a friend' }).click()
  await expect(page.getByTestId('profile-preview')).toBeVisible()
  await expect(page.getByTestId('profile-stats')).toHaveCount(0)
  await expect(page.getByRole('list', { name: 'Latest uploads' })).toHaveCount(0)
  await expect(page.getByText('Anna Rossi · History in music invited you')).toBeVisible()

  // A friend opening a real invitation sees the same.
  const invited = await page.request.post('/api/friends', { data: { name: 'Marco' } })
  const code = (await invited.json() as Friend).invitationCode!
  const context = await browser.newContext()
  opened.push(context)
  const friend = await context.newPage()
  await friend.goto(`/invite/${code}`)
  const invitation = friend.getByTestId('invitation')
  await expect(invitation).toContainText('Anna Rossi · History in music invited you')
  await expect(invitation).toContainText('Songs about the stories history forgot.')
  await expect(friend.getByTestId('invitation-owner-picture').locator('img')).toHaveAttribute('src', photo)

  // The photo removed: back to the default picture.
  await page.getByRole('tab', { name: 'You' }).click()
  await page.getByRole('button', { name: 'Edit profile' }).first().click()
  await dialog.getByRole('button', { name: 'Remove photo' }).click()
  await expect(dialog.getByRole('button', { name: 'Upload photo' })).toBeVisible()
  await expect(dialog.getByRole('region', { name: 'Photo' })).toContainText('The default picture, until you upload one.')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(account.locator('img')).toHaveAttribute('src', '/avatar-default.svg')
})
