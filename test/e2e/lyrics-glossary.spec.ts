/**
 * End-to-end, a track's glossary, the translations of the lyrics' words in other languages:
 * - the owner writes it in the editor's Lyrics tab, which says how many times each word is in
 *   the lyrics; an entry without its word sends Save back to that tab, its error shown;
 * - a visitor with the link sees each word underlined in the synced lyrics: a tap opens its
 *   translation under the line without moving the track (the rest of the line still seeks), a
 *   tap again closes it; every entry is listed after the lyrics;
 * - on plain lyrics, a line with terms is as tall as the others, and on a phone a long phrase
 *   wraps as the words around it do.
 */
import { expect, test } from './fixtures'
import { clickAndWaitForApi, createTrack, signUp, updateTrack, waitForHydration } from './helpers'

test('the owner writes a glossary, and a visitor reads the translations in the lyrics', async ({ page, browser }) => {
  await signUp(page)
  const id = await createTrack(page, 'Teutoburg', { seconds: 30 })
  const lines = [
    { time: 1, text: 'The *harjaz waits beneath the oaks' },
    { time: 2, text: 'Quintili Vare, legiones redde!' },
    { time: 3, text: 'Legiones redde, the forest cried' },
  ]
  await updateTrack(page, id, { lyrics: lines.map(l => l.text).join('\n'), lyricsSynced: lines, visibility: 'unlisted' })

  // --- The owner, in the editor's Lyrics tab ---
  await page.goto(`/tracks/${id}/edit`)
  await waitForHydration(page)
  await page.getByRole('tab', { name: 'Lyrics' }).click()
  const editor = page.getByTestId('glossary-editor')
  const entries = editor.getByTestId('glossary-entry')

  await editor.getByTestId('glossary-add').click()
  await entries.nth(0).getByTestId('glossary-term').fill('legiones redde')
  await entries.nth(0).getByTestId('glossary-language').fill('Latin')
  await entries.nth(0).getByTestId('glossary-translation').fill('give me back the legions')
  await entries.nth(0).getByTestId('glossary-note').fill('Augustus, according to Suetonius.')
  // Twice in the lyrics, whatever the case.
  await expect(entries.nth(0)).toContainText('Found 2 times in the lyrics')

  await editor.getByTestId('glossary-add').click()
  await entries.nth(1).getByTestId('glossary-term').fill('*harjas')
  await expect(entries.nth(1)).toContainText('Not in the lyrics')
  await entries.nth(1).getByTestId('glossary-term').fill('*harjaz')
  await expect(entries.nth(1)).toContainText('Found once in the lyrics')
  await entries.nth(1).getByTestId('glossary-translation').fill('army')

  // An entry left empty: Save stays on the Lyrics tab and says what is missing.
  await editor.getByTestId('glossary-add').click()
  await page.getByRole('tab', { name: 'Details' }).click()
  await page.getByTestId('save-track').click()
  await expect(page.getByRole('tab', { name: 'Lyrics' })).toHaveAttribute('aria-selected', 'true')
  await expect(entries.nth(2)).toContainText('Word or phrase is required')
  await entries.nth(2).getByTestId('glossary-remove').click()

  await clickAndWaitForApi(page, page.getByTestId('save-track'), { method: 'PATCH', path: new RegExp(`^/api/tracks/${id}$`) })

  // --- A visitor with the link ---
  const visitor = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await visitor.goto(`/t/${id}`)
  await waitForHydration(visitor)
  const lyrics = visitor.getByTestId('shared-lyrics')
  const glossed = lyrics.getByTestId('lyrics-glossed')
  await expect(glossed).toHaveText(['*harjaz', 'legiones redde', 'Legiones redde'])

  // A tap on a word: its translation under the line, the track where it was.
  await glossed.nth(1).click()
  const card = lyrics.getByTestId('lyrics-gloss-card')
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('legiones redde')
  await expect(card).toContainText('Latin')
  await expect(card).toContainText('give me back the legions')
  await expect(card).toContainText('Augustus, according to Suetonius.')
  // No jump: a seek would make the line sung (aria-current) the one at its time.
  await expect(lyrics.locator('[aria-current]')).toHaveCount(0)
  // Another word moves the card there; a tap again closes it.
  await glossed.nth(0).click()
  await expect(card).toHaveCount(1)
  await expect(card).toContainText('army')
  await glossed.nth(0).click()
  await expect(card).toHaveCount(0)

  // Every entry again, after the lyrics.
  const glossary = lyrics.getByTestId('lyrics-glossary')
  await expect(glossary.getByTestId('gloss-term')).toHaveText(['legiones redde', '*harjaz'])
  await expect(glossary.getByTestId('gloss-translation')).toHaveText(['give me back the legions', 'army'])

  // The rest of a line still jumps to it: its last words, past the underlined one.
  const third = lyrics.getByRole('button', { name: 'Legiones redde, the forest cried' })
  const size = (await third.boundingBox())!
  await third.click({ position: { x: size.width - 10, y: size.height / 2 } })
  await expect(third).toHaveAttribute('aria-current', 'true')
  await expect(card).toHaveCount(0)
})

test('a plain lyrics line with underlined words is as tall as the others', async ({ page, browser }) => {
  await signUp(page)
  const id = await createTrack(page, 'Sacred Grove')
  await updateTrack(page, id, {
    visibility: 'unlisted',
    lyrics: 'Hāligar Hain, wiz standam samana!\nThunder above us, the forest replies.\nSpears in the rain, we bring them the pain.',
    lyricsGlossary: [
      { term: 'Hāligar Hain', language: 'Proto-Germanic', translation: 'sacred grove', note: '' },
      { term: 'wiz standam samana', language: 'Proto-Germanic', translation: 'we stand together', note: '' },
    ],
  })

  const visitor = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage()
  await visitor.goto(`/t/${id}`)
  await waitForHydration(visitor)
  const lyrics = visitor.getByTestId('shared-lyrics')
  await expect(lyrics.getByRole('button', { name: 'wiz standam samana' })).toBeVisible()
  const heights = await lyrics.locator('p').evaluateAll(lines => lines.slice(0, 3).map(line => line.getBoundingClientRect().height))
  expect(heights[0]).toBe(heights[1])
  expect(heights[1]).toBe(heights[2])
})

test('on a phone, a long underlined phrase of plain lyrics wraps as the words around it do', async ({ page, browser }) => {
  await signUp(page)
  const id = await createTrack(page, 'Imperium')
  const phrase = 'Ex ferro et sanguine, imperium surrexit'
  await updateTrack(page, id, {
    visibility: 'unlisted',
    lyrics: `${phrase}!`,
    lyricsGlossary: [{ term: phrase, language: 'Latin', translation: 'from iron and blood, an empire rose', note: '' }],
  })

  const visitor = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage()
  await visitor.goto(`/t/${id}`)
  await waitForHydration(visitor)
  await visitor.getByTestId('player-lyrics-toggle').tap()
  const term = visitor.getByTestId('shared-lyrics-view').getByRole('button', { name: phrase })
  // Two lines of the phrase, the second starting at the left edge, and the "!" right after it
  // (a box of its own would wrap inside itself, centred, the "!" alone on a third line).
  const layout = await term.evaluate((span) => {
    const rects = [...span.getClientRects()]
    const line = span.parentElement!.getBoundingClientRect()
    return { pieces: rects.length, lastLeft: rects.at(-1)!.left - line.left, lastBottom: rects.at(-1)!.bottom, lineBottom: line.bottom }
  })
  expect(layout.pieces).toBeGreaterThan(1)
  expect(layout.lastLeft).toBeLessThan(1)
  expect(layout.lineBottom - layout.lastBottom).toBeLessThan(10)

  await term.tap()
  await expect(visitor.getByTestId('lyrics-gloss-card')).toContainText('from iron and blood, an empire rose')
})
