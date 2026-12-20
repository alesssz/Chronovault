/**
 * End-to-end, Replace audio: a track uploaded
 * before mastering gets a new file from its editor's File section. Its
 * metadata and lyrics stay, the duration is the new file's, the old file is
 * deleted (no orphan left in the Storage report), and the synced lyrics are
 * flagged for checking: the Sync tab's warning icon and the warning inside it, the library's icon
 * in the warning colour, until "Sync checked".
 */
import { expect, test } from './fixtures'
import { listTracks, makeWav, signUp, updateTrack, uploadTrack } from './helpers'

test.describe('Replace audio', () => {
  test('swaps the file, keeps the metadata, and flags the sync until it is checked', async ({ page }) => {
    await signUp(page)
    // The "unmastered" track: 3 seconds.
    await uploadTrack(page, 'Montgisard', { seconds: 3 })

    // Lyrics synced to it, saved straight through the API (the sync editor is tested elsewhere).
    const { id } = (await listTracks(page)).find(track => track.title === 'Montgisard')!
    await updateTrack(page, id, {
      lyrics: 'Crowned at thirteen\nA silver mask',
      lyricsSynced: [{ time: 0.5, text: 'Crowned at thirteen' }, { time: 2, text: 'A silver mask' }],
    })

    await page.goto(`/tracks/${id}/edit`)
    // The File section, with the stored file's duration.
    const file = page.locator('section[aria-labelledby="track-file-heading"]')
    await expect(file).toContainText('0:03')

    // The "master": 5 seconds, picked in the dialog.
    await file.getByTestId('replace-audio').click()
    const dialog = page.getByRole('dialog', { name: 'Replace audio' })
    await expect(dialog.getByTestId('replace-audio-sync-note')).toBeVisible()
    await dialog.locator('input[type="file"]').setInputFiles({ name: 'Montgisard (master).wav', mimeType: 'audio/wav', buffer: makeWav({ seconds: 5 }) })
    // The file chosen shows in the drop zone's place before anything is sent.
    await expect(dialog.getByTestId('replace-audio-file')).toContainText('Montgisard (master).wav')
    await expect(dialog.getByTestId('replace-audio-file')).toContainText('WAV')
    await dialog.getByTestId('replace-audio-confirm').click()

    // Done: the dialog closes, the file is the new one, the metadata the track's own.
    await expect(dialog).toBeHidden({ timeout: 30_000 })
    await expect(file).toContainText('0:05')
    await expect(page.getByTestId('field-title')).toHaveValue('Montgisard')

    // The sync is flagged: a warning icon on the tab (its words for screen readers), the warning inside it.
    const syncTab = page.getByRole('tab', { name: 'Sync to check' })
    await expect(syncTab.locator('[data-slot="leadingIcon"]')).toHaveClass(/text-warning/)
    await expect(syncTab.locator('[data-slot="trailingBadge"]')).toHaveClass(/sr-only/)
    // The three tabs across the form, an equal share each.
    const widths = await Promise.all(['Details', 'Lyrics', 'Sync to check'].map(async name => (await page.getByRole('tab', { name }).boundingBox())!.width))
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
    const form = (await page.locator('#track-form').boundingBox())!
    expect(widths.reduce((sum, width) => sum + width, 0)).toBeGreaterThan(form.width - 24)
    await syncTab.click()
    const alert = page.getByTestId('sync-check-alert')
    await expect(alert).toContainText('Audio file replaced')

    // The library shows the synced-lyrics icon in the warning colour meanwhile.
    await page.goto('/')
    const row = page.getByTestId('track-row').filter({ hasText: 'Montgisard' })
    await expect(row.getByTestId('track-lyrics-icon')).toHaveClass(/text-warning/)

    // "Sync checked" clears it: no warning, the usual icons.
    await page.goto(`/tracks/${id}/edit`)
    await page.getByRole('tab', { name: /Sync/ }).click()
    await page.getByTestId('sync-check-alert').getByRole('button', { name: 'Sync checked' }).click()
    await expect(page.getByTestId('sync-check-alert')).toBeHidden()
    await expect(page.getByRole('tab', { name: 'Sync', exact: true })).toBeVisible()
    await page.goto('/')
    await expect(page.getByTestId('track-row').filter({ hasText: 'Montgisard' }).getByTestId('track-lyrics-icon')).toHaveClass(/text-primary/)

    // The synced lines themselves are untouched, and the old file is gone: no orphan in storage.
    // The track as saved.
    const track = await (await page.request.get(`/api/tracks/${id}`)).json() as { lyricsSynced: unknown[], audioPath: string, syncNeedsReview: boolean }
    // The storage report: files no track or playlist uses.
    const storage = await (await page.request.get('/api/storage')).json() as { orphans: unknown[] }
    const after = { lines: track.lyricsSynced.length, audioPath: track.audioPath, flagged: track.syncNeedsReview, orphans: storage.orphans.length }
    expect(after).toMatchObject({ lines: 2, flagged: false, orphans: 0 })
    expect(after.audioPath).toMatch(new RegExp(`/${id}\\.[0-9a-f]{8}\\.flac$`))
  })
})
