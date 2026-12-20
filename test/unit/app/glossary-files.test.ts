/**
 * Glossary files: the download lists every track, its entries in order and a track without a
 * glossary on a row of its own; Excel, CSV and JSON read back to the same rows, which change
 * nothing on the same library.
 */
import { describe, expect, it } from 'vitest'
import type { TrackMetadata } from '~~/shared/types/track'
import { parseGlossaryRows, planGlossaryImport } from '~~/shared/utils/glossary-import'
import { GLOSSARY_FILE, glossaryCsv, glossaryJson, glossaryRows, glossaryXlsx, readGlossaryFile } from '~/lib/glossary-files'
import { parseJson } from '~/lib/metadata-files'

/** A library track with defaults. */
const track = (title: string, extra: Partial<TrackMetadata> = {}): TrackMetadata => ({
  id: title,
  title,
  composers: null,
  album: null,
  year: null,
  genreId: null,
  subgenreId: null,
  mastered: false,
  visibility: 'private',
  status: 'draft',
  description: null,
  sunoPrompt: null,
  lyrics: null,
  hasSyncedLyrics: false,
  lyricsGlossary: [],
  ...extra,
})

const library = [
  track('Night drive, "live"', {
    lyricsGlossary: [
      { term: 'Hāligar Hain', language: 'Proto-Germanic', translation: 'the holy, the "hidden"', note: 'Free reconstruction.\nUncertain reading.' },
      { term: 'veni', language: null, translation: 'I came', note: null },
    ],
  }),
  track('Artemisia'),
]

describe('glossaryRows', () => {
  it('lists the library by title, entries in order, a track without a glossary on a row of its own', () => {
    expect(glossaryRows(library)).toEqual([
      { title: 'Artemisia', term: '', language: '', translation: '', note: '' },
      { title: 'Night drive, "live"', term: 'Hāligar Hain', language: 'Proto-Germanic', translation: 'the holy, the "hidden"', note: 'Free reconstruction.\nUncertain reading.' },
      { title: 'Night drive, "live"', term: 'veni', language: '', translation: 'I came', note: '' },
    ])
  })

  it('has an example row for an empty library', () => {
    expect(glossaryRows([])).toHaveLength(1)
  })
})

describe('the downloads read back', () => {
  /** A download read back as an uploaded file, then parsed as the import does. */
  async function readBack(blob: Blob, name: string) {
    const { headers, rows } = await readGlossaryFile(new File([blob], name))
    return parseGlossaryRows(rows, headers)
  }

  it('give the same rows in every format, which change nothing on the same library', async () => {
    const rows = glossaryRows(library)
    const csv = await readBack(glossaryCsv(rows), 'chronovault-glossary.csv')
    const json = await readBack(glossaryJson(rows), 'chronovault-glossary.json')
    const xlsx = await readBack(await glossaryXlsx(rows), 'chronovault-glossary.xlsx')
    const entries = (parsed: typeof csv) => parsed.rows.map(row => ({ title: row.title, entry: row.entry, errors: row.errors }))
    expect(entries(csv)).toEqual([
      { title: 'Artemisia', entry: null, errors: [] },
      { title: 'Night drive, "live"', entry: library[0]!.lyricsGlossary[0], errors: [] },
      { title: 'Night drive, "live"', entry: library[0]!.lyricsGlossary[1], errors: [] },
    ])
    expect(entries(json)).toEqual(entries(csv))
    expect(entries(xlsx)).toEqual(entries(csv))
    const plan = planGlossaryImport(xlsx, library)
    expect(plan.updates).toEqual([])
    expect(plan.unchanged).toHaveLength(2)
  })

  it('take a JSON object holding the list as "glossary", and say what they expect otherwise', () => {
    expect(parseJson('{ "glossary": [{ "title": "A", "term": "b" }] }', GLOSSARY_FILE).rows).toHaveLength(1)
    expect(() => parseJson('{ "tracks": [] }', GLOSSARY_FILE)).toThrow('one per entry (or { "glossary": [ … ] })')
  })
})
