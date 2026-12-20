/**
 * Glossary import: rows read into entries as the edit page checks them, each title's rows
 * replacing its track's glossary in the file's order, a title alone emptying it, and every title
 * that cannot be applied set apart with why; a track the file does not name is never touched.
 */
import { describe, expect, it } from 'vitest'
import type { GlossaryEntry, TrackMetadata } from '~~/shared/types/track'
import { glossaryColumnOf, parseGlossaryRows, planGlossaryImport, rowsLabel } from '~~/shared/utils/glossary-import'
import type { ImportCell } from '~~/shared/utils/metadata-import'

/** A library track with defaults. */
function track(id: string, title: string, extra: Partial<TrackMetadata> = {}): TrackMetadata {
  return {
    id,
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
  }
}

const VENI: GlossaryEntry = { term: 'veni', language: 'Latin', translation: 'I came', note: null }
const VIDI: GlossaryEntry = { term: 'vidi', language: 'Latin', translation: 'I saw', note: 'Caesar, 47 BC.' }

/** Rows as the readers hand them over, numbered from 2 under a header row. */
function rows(headers: string[], ...cells: ImportCell[][]) {
  return { headers, rows: cells.map((row, i) => ({ line: i + 2, cells: Object.fromEntries(headers.map((h, c) => [h, row[c]])) })) }
}

const HEADERS = ['title', 'term', 'language', 'translation', 'note']

/** Parses and plans rows against a library. */
function plan(library: TrackMetadata[], ...cells: ImportCell[][]) {
  const file = rows(HEADERS, ...cells)
  return planGlossaryImport(parseGlossaryRows(file.rows, file.headers), library)
}

describe('glossaryColumnOf', () => {
  it.each([
    ['Title', 'title'],
    ['Song', 'title'],
    ['Word or phrase', 'term'],
    ['TERM', 'term'],
    ['Language', 'language'],
    ['Meaning', 'translation'],
    ['Notes', 'note'],
    ['lyrics', null],
  ])('%s → %s', (header, column) => {
    expect(glossaryColumnOf(header)).toBe(column)
  })
})

describe('parseGlossaryRows', () => {
  it('reads entries as the edit page checks them: trimmed, empty optional cells as null', () => {
    const file = rows(['Song', 'Word or phrase', 'Language', 'Translation', 'Note', 'Page'],
      [' Artemisia ', ' veni ', '', 'I came', '', 3],
      ['', 'orphan', '', 'no title', '', ''])
    const parsed = parseGlossaryRows(file.rows, file.headers)
    expect(parsed.ignoredHeaders).toEqual(['Page'])
    expect(parsed.missingColumns).toEqual([])
    // The row without a title is dropped.
    expect(parsed.rows).toEqual([{ line: 2, title: 'Artemisia', entry: { term: 'veni', language: null, translation: 'I came', note: null }, errors: [] }])
  })

  it('keeps a title alone as a row without an entry, and says what is wrong with a row', () => {
    const file = rows(HEADERS, ['A', '', '', '', ''], ['B', 'vidi', '', '', ''], ['C', '', 'Latin', 'I saw', ''])
    expect(parseGlossaryRows(file.rows, file.headers).rows).toEqual([
      { line: 2, title: 'A', entry: null, errors: [] },
      { line: 3, title: 'B', entry: null, errors: ['translation: Translation is required'] },
      { line: 4, title: 'C', entry: null, errors: ['term: Word or phrase is required'] },
    ])
  })

  it('refuses a file without the columns every entry needs (the metadata file, say)', () => {
    const file = rows(['title', 'album', 'lyrics'], ['A', 'B', 'C'])
    expect(parseGlossaryRows(file.rows, file.headers)).toMatchObject({ rows: [], missingColumns: ['term', 'translation'] })
  })
})

describe('planGlossaryImport', () => {
  it('replaces a named track\'s glossary with its rows, in the file\'s order, and leaves the others alone', () => {
    const library = [
      track('t1', 'Artemisia', { lyricsGlossary: [VENI], lyrics: 'Vidi, veni' }),
      track('t2', 'Night drive', { lyricsGlossary: [VIDI] }),
    ]
    const result = plan(library,
      ['artemisia', 'vidi', 'Latin', 'I saw', 'Caesar, 47 BC.'],
      ['Artemisia', 'veni', 'Latin', 'I came', ''])
    expect(result.updates).toEqual([{
      trackId: 't1',
      title: 'Artemisia',
      lines: [2, 3],
      entries: [VIDI, VENI],
      from: 1,
      edited: false,
      notInLyrics: [],
    }])
    // Night drive is not in the file: not even listed.
    expect(result.unchanged).toEqual([])
  })

  it('changes nothing when the rows are the glossary, and empties one for a title alone', () => {
    const library = [track('t1', 'Artemisia', { lyricsGlossary: [VENI, VIDI] }), track('t2', 'Night drive', { lyricsGlossary: [VIDI] }), track('t3', 'Dawn')]
    const result = plan(library,
      ['Artemisia', 'veni', 'Latin', 'I came', ''],
      ['Artemisia', 'vidi', 'Latin', 'I saw', 'Caesar, 47 BC.'],
      ['Night drive', '', '', '', ''],
      ['Dawn', '', '', '', ''])
    expect(result.unchanged).toEqual([{ lines: [2, 3], title: 'Artemisia' }, { lines: [5], title: 'Dawn' }])
    expect(result.updates).toMatchObject([{ title: 'Night drive', entries: [], from: 1 }])
  })

  it('says an edit that keeps the count, and the terms the plain lyrics do not have', () => {
    const library = [
      track('t1', 'Artemisia', { lyricsGlossary: [VENI], lyrics: '[Verse]\nVeni, vidi' }),
      // Synced lyrics without plain ones: not checked.
      track('t2', 'Night drive', { hasSyncedLyrics: true }),
    ]
    const result = plan(library, ['Artemisia', 'vici', 'Latin', 'I conquered', ''], ['Night drive', 'vici', '', 'I conquered', ''])
    expect(result.updates).toMatchObject([
      { title: 'Artemisia', from: 1, edited: true, notInLyrics: ['vici'] },
      { title: 'Night drive', from: 0, edited: false, notInLyrics: [] },
    ])
  })

  it('skips titles it cannot apply, with why, keeping their glossaries', () => {
    const library = [track('t1', 'Artemisia', { lyricsGlossary: [VENI] }), track('t2', 'Twin'), track('t3', 'twin'), track('t4', 'Long')]
    const long = Array.from({ length: 101 }, (_, i) => ['Long', `w${i}`, '', 'x', ''])
    const result = plan(library,
      ['Nowhere', 'veni', '', 'I came', ''],
      ['Twin', 'veni', '', 'I came', ''],
      ['Artemisia', 'vidi', '', 'I saw', ''],
      ['Artemisia', 'vici', '', '', ''],
      ...long)
    expect(result.notFound).toEqual([{ lines: [2], title: 'Nowhere' }])
    expect(result.ambiguous).toEqual([{ lines: [3], title: 'Twin', count: 2 }])
    // One bad row keeps the whole glossary: saving the others would drop that entry.
    expect(result.invalid).toEqual([{ line: 5, title: 'Artemisia', errors: ['translation: Translation is required'] }])
    expect(result.tooMany).toEqual([{ lines: Array.from({ length: 101 }, (_, i) => i + 6), title: 'Long', count: 101 }])
    expect(result.updates).toEqual([])
  })
})

describe('rowsLabel', () => {
  it.each([
    [[4], 'Row 4'],
    [[4, 5, 6], 'Rows 4–6'],
    [[4, 7], 'Rows 4, 7'],
  ])('%j → %s', (lines, label) => {
    expect(rowsLabel(lines)).toBe(label)
  })
})
