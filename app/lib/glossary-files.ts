/**
 * The lyrics glossary's export and import files (pages/tracks/import.vue):
 * one row per entry (title, term, language, translation, note), every track
 * of the library listed, those without a glossary on a row with only their
 * title. The download is the export and the template alike: imported back
 * unchanged, it changes nothing (shared/utils/glossary-import.ts).
 *
 * Read by the metadata files' readers (app/lib/metadata-files.ts), given the
 * glossary's columns; written in the same formats and the same colours.
 */
import type { TrackMetadata } from '~~/shared/types/track'
import { GLOSSARY_COLUMNS, GLOSSARY_COLUMN_HELP, glossaryColumnOf, type GlossaryColumn } from '~~/shared/utils/glossary-import'
import { COLOURS, csvBlob, readMetadataFile, type FileKind, type MetadataFile } from './metadata-files'

/** The glossary file: one row per entry. */
export const GLOSSARY_FILE: FileKind = { known: header => glossaryColumnOf(header) !== null, listKey: 'glossary', item: 'entry' }

/** Reads a filled-in glossary file, by its extension. Throws a message the page shows. */
export function readGlossaryFile(file: File): Promise<MetadataFile> {
  return readMetadataFile(file, GLOSSARY_FILE)
}

/** A download row: each column's value as text ('' for nothing). */
export type GlossaryRow = Record<GlossaryColumn, string>

/**
 * The download's rows: every track by title, its entries in its glossary's
 * order, a track without one on a row of its own (so the file names every
 * title, to fill in). Without tracks, one example row shows the shape.
 */
export function glossaryRows(library: TrackMetadata[]): GlossaryRow[] {
  if (!library.length) {
    return [{ title: 'My song', term: 'carpe diem', language: 'Latin', translation: 'seize the day', note: 'Horace, Odes 1.11.' }]
  }
  return [...library]
    .sort((a, b) => a.title.localeCompare(b.title, 'en'))
    .flatMap(track => track.lyricsGlossary.length
      ? track.lyricsGlossary.map(entry => ({
          title: track.title,
          term: entry.term,
          language: entry.language ?? '',
          translation: entry.translation,
          note: entry.note ?? '',
        }))
      : [{ title: track.title, term: '', language: '', translation: '', note: '' }])
}

/** The CSV download: one line per entry. */
export function glossaryCsv(rows: GlossaryRow[]): Blob {
  return csvBlob(GLOSSARY_COLUMNS, rows)
}

/** The JSON download: a list of objects, an empty value null. */
export function glossaryJson(rows: GlossaryRow[]): Blob {
  const objects = rows.map(row => Object.fromEntries(GLOSSARY_COLUMNS.map(column => [column, row[column] === '' ? null : row[column]])))
  return new Blob([`${JSON.stringify(objects, null, 2)}\n`], { type: 'application/json' })
}

/** Column widths, in characters. */
const COLUMN_WIDTHS: Record<GlossaryColumn, number> = { title: 30, term: 28, language: 14, translation: 40, note: 60 }

/** The columns' letters, for the red-cell formulas (A to E). */
const LETTER = Object.fromEntries(GLOSSARY_COLUMNS.map((column, i) => [column, String.fromCharCode(65 + i)])) as Record<GlossaryColumn, string>

/** Rows above the headers: the title band and the note. */
const ROWS_ABOVE_HEADERS = 2

/**
 * Conditional formatting: a cell the import would refuse turns red as it is
 * typed, down to row 1000: a term without a translation, a translation
 * without a term, an entry without a title (such a row is dropped).
 */
function missingCellRules(firstRow: number) {
  const lastRow = Math.max(firstRow + 1000, 1000)
  const cell = (column: GlossaryColumn) => `${LETTER[column]}${firstRow}`
  /** Any of these cells filled in. */
  const anyOf = (columns: GlossaryColumn[]) => `OR(${columns.map(c => `${cell(c)}<>""`).join(',')})`
  const rule = (column: GlossaryColumn, others: GlossaryColumn[]) => ({
    cellRange: { from: { row: firstRow, column: GLOSSARY_COLUMNS.indexOf(column) + 1 }, to: { row: lastRow, column: GLOSSARY_COLUMNS.indexOf(column) + 1 } },
    condition: { formula: `AND(${cell(column)}="",${anyOf(others)})` },
    style: { backgroundColor: COLOURS.errorBackground, textColor: COLOURS.errorText, fontWeight: 'bold' as const },
  })
  return [
    rule('title', ['term', 'language', 'translation', 'note']),
    rule('term', ['language', 'translation', 'note']),
    rule('translation', ['term', 'language', 'note']),
  ]
}

/**
 * The Excel download, in the metadata download's colours: the "Glossary"
 * sheet (a dark band with the title and how to fill it in, the headers, the
 * title column bold on gold, each track's rows tinted alike, so where one
 * ends shows), then a "Help" sheet saying what each column takes.
 */
export async function glossaryXlsx(rows: GlossaryRow[]): Promise<Blob> {
  const { default: writeExcelFile } = await import('write-excel-file/universal')
  const span = GLOSSARY_COLUMNS.length
  const covered = (count: number) => Array.from({ length: count - 1 }, () => null)

  const band = [
    { value: 'Chronovault · Lyrics glossary', type: String, columnSpan: span, backgroundColor: COLOURS.night900, textColor: COLOURS.gold400, fontWeight: 'bold' as const, fontSize: 16, alignVertical: 'center' as const, indent: 1, height: 36 },
    ...covered(span),
  ]
  const note = [
    {
      value: 'One row per word or phrase. A track\'s rows replace its whole glossary, in their order; a track the file does not name keeps its own, and a title alone leaves the track without one. Keep the titles as they are: they are how each row finds its track. A cell in red is one the import needs.',
      type: String,
      columnSpan: span,
      backgroundColor: COLOURS.night800,
      textColor: COLOURS.night300,
      fontSize: 10,
      wrap: true,
      alignVertical: 'center' as const,
      indent: 1,
      height: 32,
    },
    ...covered(span),
  ]
  const headers = GLOSSARY_COLUMNS.map(column => ({
    value: column,
    type: String,
    fontWeight: 'bold' as const,
    backgroundColor: column === 'title' ? COLOURS.gold400 : COLOURS.night800,
    textColor: column === 'title' ? COLOURS.night900 : COLOURS.white,
    bottomBorderStyle: 'medium' as const,
    bottomBorderColor: COLOURS.gold400,
    alignVertical: 'center' as const,
    height: 24,
  }))
  // Each track's rows one tint, the next track's the other.
  let track = 0
  const body = rows.map((row, index) => {
    if (index > 0 && row.title !== rows[index - 1]!.title) track++
    return GLOSSARY_COLUMNS.map(column => ({
      value: row[column],
      type: String,
      backgroundColor: column === 'title' ? COLOURS.gold50 : track % 2 ? COLOURS.night50 : COLOURS.white,
      borderStyle: 'thin' as const,
      borderColor: COLOURS.night200,
      alignVertical: 'top' as const,
      fontWeight: column === 'title' || column === 'term' ? 'bold' as const : undefined,
      wrap: column === 'translation' || column === 'note',
    }))
  })

  const helpBand = [
    { value: 'Chronovault · What each column takes', type: String, columnSpan: 2, backgroundColor: COLOURS.night900, textColor: COLOURS.gold400, fontWeight: 'bold' as const, fontSize: 16, alignVertical: 'center' as const, indent: 1, height: 36 },
    null,
  ]
  const helpHeaders = ['Column', 'What it takes'].map(value => ({ value, type: String, fontWeight: 'bold' as const, backgroundColor: COLOURS.night800, textColor: COLOURS.white, bottomBorderStyle: 'medium' as const, bottomBorderColor: COLOURS.gold400, height: 24, alignVertical: 'center' as const }))
  const helpRow = (name: string, text: string, index: number, key = false) => {
    const style = { backgroundColor: key ? COLOURS.gold50 : index % 2 ? COLOURS.night50 : COLOURS.white, borderStyle: 'thin' as const, borderColor: COLOURS.night200, alignVertical: 'top' as const }
    return [{ value: name, type: String, fontWeight: 'bold' as const, ...style }, { value: text, type: String, wrap: true, ...style }]
  }
  const help = [
    helpBand,
    helpHeaders,
    ...GLOSSARY_COLUMNS.map((column, index) => helpRow(column, GLOSSARY_COLUMN_HELP[column], index, column === 'title')),
    helpRow('a title alone', 'A row with only a title: the track has no glossary. Alone, it empties the track\'s glossary; next to the track\'s other rows, it changes nothing.', GLOSSARY_COLUMNS.length),
    helpRow('new rows', 'A row whose title no track has is skipped, and listed on the import page with the others it skips.', GLOSSARY_COLUMNS.length + 1),
  ]

  return writeExcelFile([
    {
      data: [band, note, headers, ...body],
      sheet: 'Glossary',
      columns: GLOSSARY_COLUMNS.map(column => ({ width: COLUMN_WIDTHS[column] })),
      stickyRowsCount: ROWS_ABOVE_HEADERS + 1,
      showGridLines: false,
      conditionalFormatting: missingCellRules(ROWS_ABOVE_HEADERS + 2),
    },
    { data: help, sheet: 'Help', columns: [{ width: 22 }, { width: 90 }], showGridLines: false },
  ]).toBlob()
}
