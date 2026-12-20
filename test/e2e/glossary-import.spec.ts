/**
 * End-to-end, the lyrics glossaries' export and import, the Export & import page's second tab: the CSV download
 * lists every track, a track without a glossary on a row of its own; a filled-in file, as Excel
 * in Italian saves it, shows each glossary it replaces, a term the lyrics do not have, and the
 * titles it skips, before anything is saved; Apply saves the glossaries, in the file's order, as
 * the API then reads them, and leaves a track the file does not name as it was. The JSON export
 * imported back as it is changes nothing, and stays on screen across a switch of tab.
 */
import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures'
import { createTrack, signUp, updateTrack, waitForHydration } from './helpers'

test('a glossary download, a filled-in file, a preview, then the glossaries saved', async ({ page }) => {
  test.setTimeout(90_000)
  await signUp(page)
  const teutoburgId = await createTrack(page, 'Teutoburg')
  const artemisiaId = await createTrack(page, 'Artemisia')
  const dawnId = await createTrack(page, 'Dawn')
  await updateTrack(page, teutoburgId, { lyrics: 'Quintili Vare, legiones redde!\nThe *harjaz waits' })
  const kept = [{ term: 'luce', language: 'Italian', translation: 'light', note: null }]
  await updateTrack(page, dawnId, { lyricsGlossary: kept })
  /** A track's glossary as the API reads it. */
  const glossary = async (id: string) => ((await (await page.request.get(`/api/tracks/${id}`)).json()) as { lyricsGlossary: unknown }).lyricsGlossary

  await page.goto('/tracks/import')
  await waitForHydration(page)
  await page.getByRole('tab', { name: 'Lyrics glossaries' }).click()

  // --- The CSV download: every track, Dawn's entry, the others on a row of their own ---
  const download = page.waitForEvent('download')
  await page.getByTestId('glossary-csv').click()
  const template = await download
  expect(template.suggestedFilename()).toBe('chronovault-glossary.csv')
  const lines = (await readFile((await template.path())!, 'utf8')).split('\r\n')
  expect(lines.slice(0, 4)).toEqual(['﻿title,term,language,translation,note', 'Artemisia,,,,', 'Dawn,luce,Italian,light,', 'Teutoburg,,,,'])

  // --- A filled-in file, as Excel in Italian saves it ---
  const csv = [
    'Song;Word or phrase;Language;Translation;Note',
    'teutoburg;legiones redde;Latin;give me back the legions;"Augustus; according to Suetonius."',
    'Teutoburg;*harjaz;Proto-Germanic;army;',
    'Teutoburg;Varus;Latin;Publius Quinctilius Varus;',
    'Artemisia;pennello;Italian;;',
    'Nowhere;veni;Latin;I came;',
  ].join('\r\n')
  await page.getByTestId('glossary-dropzone').setInputFiles({ name: 'glossary.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })

  await expect(page.getByTestId('glossary-summary')).toContainText('1 glossary to update')
  await expect(page.getByTestId('glossary-skipped')).toContainText('2 titles will be skipped')
  await expect(page.getByTestId('glossary-invalid')).toContainText('Row 5, “Artemisia”: translation: Translation is required.')
  await expect(page.getByTestId('glossary-not-found')).toContainText('Row 6, “Nowhere”: no track has this title.')
  const update = page.getByTestId('glossary-update')
  await expect(update).toContainText('Teutoburg')
  await expect(update).toContainText('0 → 3 entries')
  // "Vare" is in the lyrics, "Varus" is not.
  await expect(update.getByTestId('glossary-not-in-lyrics')).toHaveText('Not in the lyrics, so not underlined: “Varus”.')
  expect(await glossary(teutoburgId)).toEqual([])

  // --- Apply ---
  await page.getByTestId('glossary-apply').click()
  await expect(page.getByTestId('glossary-result')).toContainText('1 glossary updated')
  expect(await glossary(teutoburgId)).toEqual([
    { term: 'legiones redde', language: 'Latin', translation: 'give me back the legions', note: 'Augustus; according to Suetonius.' },
    { term: '*harjaz', language: 'Proto-Germanic', translation: 'army', note: null },
    { term: 'Varus', language: 'Latin', translation: 'Publius Quinctilius Varus', note: null },
  ])
  // Not in the file: as it was.
  expect(await glossary(dawnId)).toEqual(kept)
  expect(await glossary(artemisiaId)).toEqual([])

  // --- The JSON export, imported back as it is, changes nothing ---
  const exported = page.waitForEvent('download')
  await page.getByTestId('glossary-json').click()
  const json = await readFile((await (await exported).path())!, 'utf8')
  expect(JSON.parse(json)).toContainEqual({ title: 'Teutoburg', term: '*harjaz', language: 'Proto-Germanic', translation: 'army', note: null })
  await page.getByTestId('glossary-dropzone').setInputFiles({ name: 'chronovault-glossary.json', mimeType: 'application/json', buffer: Buffer.from(json) })
  await expect(page.getByTestId('glossary-summary')).toContainText('0 glossaries to update')
  await expect(page.getByTestId('glossary-summary')).toContainText('3 unchanged')
  await expect(page.getByTestId('glossary-apply')).toBeDisabled()

  // The other tab and back: the file read is still there.
  await page.getByRole('tab', { name: 'Metadata' }).click()
  await expect(page.getByTestId('glossary-preview')).toBeHidden()
  await expect(page.getByTestId('template-csv')).toBeVisible()
  await page.getByRole('tab', { name: 'Lyrics glossaries' }).click()
  await expect(page.getByTestId('glossary-summary')).toContainText('3 unchanged')
})
