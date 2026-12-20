import { MAX_GLOSSARY_ENTRIES, glossaryEntrySchema } from '../schemas/track'
import type { GlossaryEntry, TrackMetadata } from '../types/track'
import { countGlossaryTerms, shownLyricLines } from './glossary'
import type { ImportCell, ImportRow } from './metadata-import'
import { foldCase } from './text'

/**
 * Glossary import: the lyrics glossaries of many tracks from one file (Excel,
 * CSV or JSON), one row per entry, matched to the library by title like the
 * metadata import (shared/utils/metadata-import.ts), whose file readers it
 * shares (app/lib/metadata-files.ts).
 *
 * A track the file names gets its glossary replaced by its rows, in the
 * file's order; a track the file does not name keeps its own. A title on a
 * row with nothing else is a track without a glossary: the export writes
 * every track, those without one on a row of their own, so the export
 * imported back changes nothing, and such a row alone empties a glossary.
 * A track with a row that cannot be read keeps its glossary as it is: saving
 * the other rows would drop that entry.
 */

/** The file's columns, in the downloads' order. `title` is the key. */
export const GLOSSARY_COLUMNS = ['title', 'term', 'language', 'translation', 'note'] as const

/** One of the glossary file's columns. */
export type GlossaryColumn = (typeof GLOSSARY_COLUMNS)[number]

/** What each column holds: the Excel download's Help sheet and the import page say it. */
export const GLOSSARY_COLUMN_HELP: Record<GlossaryColumn, string> = {
  title: 'The track\'s title, exactly as in the library (case aside): how the row finds its track. A track\'s rows replace its whole glossary, in their order; a track the file does not name keeps its own.',
  term: 'The word or phrase, as written in the lyrics, where it is underlined (case aside).',
  language: 'Optional, e.g. Latin.',
  translation: 'What it means.',
  note: 'Optional: a short note under the translation.',
}

/** Every header a column answers to, folded as metadata-import folds them (lower case, no spaces, underscores or dashes). */
const HEADER_NAMES: Record<GlossaryColumn, string[]> = {
  title: ['title', 'name', 'track', 'song'],
  term: ['term', 'word', 'phrase', 'wordorphrase'],
  language: ['language', 'lang'],
  translation: ['translation', 'meaning'],
  note: ['note', 'notes'],
}

/** A folded header → its column. */
const COLUMN_BY_HEADER = new Map<string, GlossaryColumn>(
  GLOSSARY_COLUMNS.flatMap(column => HEADER_NAMES[column].map(name => [name, column] as const)),
)

/** The column a header names, or null for one the import does not know (it is ignored, and said so). */
export function glossaryColumnOf(header: string): GlossaryColumn | null {
  return COLUMN_BY_HEADER.get(header.trim().toLocaleLowerCase('en').replace(/[\s_-]+/g, '')) ?? null
}

/** A row read: its title, and its entry (null for a title alone), or why it cannot be. */
export interface ParsedGlossaryRow {
  line: number
  title: string
  entry: GlossaryEntry | null
  /** One message per cell that could not be read ("translation: Translation is required"). */
  errors: string[]
}

/** The file's rows read, with what concerns the whole file. */
export interface ParsedGlossary {
  rows: ParsedGlossaryRow[]
  /** Headers no column answers to: ignored. */
  ignoredHeaders: string[]
  /**
   * Columns the file must have and lacks: title, term, translation. Without
   * one the file is refused: every row would read as a title alone, and
   * empty its track's glossary (the metadata download picked by mistake).
   */
  missingColumns: GlossaryColumn[]
}

/** A cell as text: '' for nothing (numbers and booleans as written, a date as its year-month-day). */
function cellText(cell: ImportCell): string {
  if (cell === null || cell === undefined) return ''
  if (cell instanceof Date) return cell.toISOString().slice(0, 10)
  return String(cell).trim()
}

/** Columns every glossary file has. */
const REQUIRED_COLUMNS: GlossaryColumn[] = ['title', 'term', 'translation']

/** Reads every row into an entry, checked as the edit page checks it. A row with no title is dropped. */
export function parseGlossaryRows(rows: ImportRow[], headers: string[]): ParsedGlossary {
  const columns = new Map(headers.map(header => [header, glossaryColumnOf(header)]))
  const ignoredHeaders = headers.filter(header => header.trim() !== '' && columns.get(header) === null)
  // The first header of each column (a second one naming it is ignored, like an unknown one).
  const headerOf = new Map<GlossaryColumn, string>()
  for (const [header, column] of columns) {
    if (column && !headerOf.has(column)) headerOf.set(column, header)
    else if (column) ignoredHeaders.push(header)
  }
  const missingColumns = REQUIRED_COLUMNS.filter(column => !headerOf.has(column))
  if (missingColumns.length) return { rows: [], ignoredHeaders, missingColumns }

  const parsed: ParsedGlossaryRow[] = []
  for (const row of rows) {
    const text = (column: GlossaryColumn) => {
      const header = headerOf.get(column)
      return header === undefined ? '' : cellText(row.cells[header])
    }
    const title = text('title')
    if (!title) continue
    const fields = { term: text('term'), language: text('language'), translation: text('translation'), note: text('note') }
    if (Object.values(fields).every(value => value === '')) {
      parsed.push({ line: row.line, title, entry: null, errors: [] })
      continue
    }
    const result = glossaryEntrySchema.safeParse(fields)
    parsed.push(result.success
      ? { line: row.line, title, entry: result.data, errors: [] }
      : { line: row.line, title, entry: null, errors: result.error.issues.map(issue => `${String(issue.path[0])}: ${issue.message}`) })
  }
  return { rows: parsed, ignoredHeaders, missingColumns: [] }
}

/** A track whose glossary the import replaces. */
export interface GlossaryUpdate {
  trackId: string
  /** The library's title (the file's may differ in case). */
  title: string
  /** The file's rows of this track. */
  lines: number[]
  /** The new glossary, in the file's order. */
  entries: GlossaryEntry[]
  /** Entries before. */
  from: number
  /** As many entries as before, but not the same ones. */
  edited: boolean
  /** Terms not found in the track's plain lyrics: a spelling to check (not checked for synced lyrics without plain ones). */
  notInLyrics: string[]
}

/** The import, ready to show and to apply. */
export interface GlossaryPlan {
  updates: GlossaryUpdate[]
  /** Tracks whose rows are already their glossary. */
  unchanged: { lines: number[], title: string }[]
  /** Titles no track has. */
  notFound: { lines: number[], title: string }[]
  /** Titles several tracks share: the rows cannot tell which (none is changed). */
  ambiguous: { lines: number[], title: string, count: number }[]
  /** Rows that cannot be read: their track keeps its glossary. */
  invalid: { line: number, title: string, errors: string[] }[]
  /** Tracks with more entries than a glossary holds: kept as they are. */
  tooMany: { lines: number[], title: string, count: number }[]
}

/** The same entries, in the same order. */
function sameGlossary(a: GlossaryEntry[], b: GlossaryEntry[]): boolean {
  return a.length === b.length && a.every((entry, i) => {
    const other = b[i]!
    return entry.term === other.term && entry.language === other.language && entry.translation === other.translation && entry.note === other.note
  })
}

/** "Row 4", "Rows 4–9" (consecutive), "Rows 4, 7, 9". */
export function rowsLabel(lines: number[]): string {
  if (lines.length === 1) return `Row ${lines[0]}`
  const consecutive = lines.every((line, i) => i === 0 || line === lines[i - 1]! + 1)
  return consecutive ? `Rows ${lines[0]}–${lines.at(-1)}` : `Rows ${lines.join(', ')}`
}

/**
 * Matches the rows to the library by title (trimmed, case aside) and
 * compares each track's rows with its glossary. Nothing is applied.
 */
export function planGlossaryImport(parsed: ParsedGlossary, library: TrackMetadata[]): GlossaryPlan {
  const plan: GlossaryPlan = { updates: [], unchanged: [], notFound: [], ambiguous: [], invalid: [], tooMany: [] }

  const tracksByTitle = new Map<string, TrackMetadata[]>()
  for (const track of library) {
    const key = foldCase(track.title)
    tracksByTitle.set(key, [...(tracksByTitle.get(key) ?? []), track])
  }
  // The file's rows by folded title, in the file's order: each title's rows are one glossary.
  const rowsByTitle = new Map<string, ParsedGlossaryRow[]>()
  for (const row of parsed.rows) {
    const key = foldCase(row.title)
    rowsByTitle.set(key, [...(rowsByTitle.get(key) ?? []), row])
  }

  for (const [key, rows] of rowsByTitle) {
    const lines = rows.map(row => row.line)
    const title = rows[0]!.title
    const tracks = tracksByTitle.get(key) ?? []
    if (!tracks.length) {
      plan.notFound.push({ lines, title })
      continue
    }
    if (tracks.length > 1) {
      plan.ambiguous.push({ lines, title, count: tracks.length })
      continue
    }
    const invalid = rows.filter(row => row.errors.length)
    if (invalid.length) {
      plan.invalid.push(...invalid.map(row => ({ line: row.line, title: row.title, errors: row.errors })))
      continue
    }
    const track = tracks[0]!
    // A title alone among entries adds nothing: only a title with no entry at all empties the glossary.
    const entries = rows.flatMap(row => (row.entry ? [row.entry] : []))
    if (entries.length > MAX_GLOSSARY_ENTRIES) {
      plan.tooMany.push({ lines, title: track.title, count: entries.length })
      continue
    }
    if (sameGlossary(entries, track.lyricsGlossary)) {
      plan.unchanged.push({ lines, title: track.title })
      continue
    }
    // Synced lyrics without plain ones: the lines are not here, so nothing is said rather than every term flagged.
    const checkable = track.lyrics !== null || !track.hasSyncedLyrics
    const counts = checkable ? countGlossaryTerms(entries, shownLyricLines(null, track.lyrics)) : []
    plan.updates.push({
      trackId: track.id,
      title: track.title,
      lines,
      entries,
      from: track.lyricsGlossary.length,
      edited: entries.length === track.lyricsGlossary.length,
      notInLyrics: checkable ? entries.filter((_, i) => counts[i] === 0).map(entry => entry.term) : [],
    })
  }
  plan.updates.sort((a, b) => a.lines[0]! - b.lines[0]!)
  return plan
}
