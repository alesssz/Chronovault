import type { GlossaryEntry, SyncedLyricLine } from '../types/track'
import { isSectionHeader } from './lyrics'

/**
 * Finding a track's glossary terms in its lyrics: the lyrics view marks each
 * one, the editor counts them.
 *
 * A term matches as a whole word or phrase: not inside a longer word ("rex"
 * is not found in "rexit"), whatever the case (Unicode case folding, Greek
 * included), any run of spaces in the lyrics matching a space of the term.
 * Where two terms overlap, the longer one wins: "legiones redde" before
 * "legiones". Section headers are never searched: they are titles, not sung.
 *
 * Terms and lines are compared in one Unicode form (NFC): lyrics read from a
 * file's tags may write "ā" as "a" plus a macron, a typed term as one
 * character, and the two would never match. The segments are the line in that
 * form, which reads the same.
 */

/** A piece of a lyric line: plain text, or a glossary term (`entry`: its index in the glossary). */
export interface GlossSegment {
  text: string
  entry?: number
}

/** A letter or digit of any script: what a term must not touch on either side. */
const WORD_CHAR = '[\\p{L}\\p{N}\\p{M}]'

/** Escapes a term for a regular expression, any whitespace in it matching any run of whitespace. */
function termPattern(term: string): string {
  return term.trim().split(/\s+/).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')
}

/**
 * One regular expression for the whole glossary: a group per term, longest
 * first (an alternation takes its first match, not its longest), and the
 * group's number leads back to the entry. Null for a glossary with no term.
 */
function glossaryRegExp(glossary: GlossaryEntry[]): { regexp: RegExp, entries: number[] } | null {
  const entries = glossary
    .map((entry, index) => ({ index, term: entry.term.normalize('NFC').trim() }))
    .filter(entry => entry.term !== '')
    .sort((a, b) => b.term.length - a.term.length)
  if (!entries.length) return null
  const groups = entries.map(entry => `(${termPattern(entry.term)})`).join('|')
  return {
    regexp: new RegExp(`(?<!${WORD_CHAR})(?:${groups})(?!${WORD_CHAR})`, 'giu'),
    entries: entries.map(entry => entry.index),
  }
}

/**
 * Returns a function that splits a lyric line into plain text and glossary
 * terms. Built once per glossary: the lyrics view calls it for every line.
 */
export function glossaryMatcher(glossary: GlossaryEntry[]): (line: string) => GlossSegment[] {
  const compiled = glossaryRegExp(glossary)
  return (raw) => {
    const line = raw.normalize('NFC')
    if (!compiled || isSectionHeader(line)) return [{ text: line }]
    const segments: GlossSegment[] = []
    let last = 0
    for (const match of line.matchAll(compiled.regexp)) {
      // The group that matched: the term's place among the sorted entries.
      const group = match.slice(1).findIndex(value => value !== undefined)
      if (match.index > last) segments.push({ text: line.slice(last, match.index) })
      segments.push({ text: match[0], entry: compiled.entries[group] })
      last = match.index + match[0].length
    }
    if (last < line.length || !segments.length) segments.push({ text: line.slice(last) })
    return segments
  }
}

/**
 * The lines the lyrics view shows: the synced ones when there are any (they
 * win over the plain text there too), else the plain text's.
 */
export function shownLyricLines(synced: SyncedLyricLine[] | null, plain: string | null): string[] {
  if (synced?.length) return synced.filter(line => !line.section).map(line => line.text)
  return (plain ?? '').split(/\r?\n/)
}

/** How many times each entry of the glossary is found in these lines (0: none, a spelling to check). */
export function countGlossaryTerms(glossary: GlossaryEntry[], lines: string[]): number[] {
  const counts = glossary.map(() => 0)
  const match = glossaryMatcher(glossary)
  for (const line of lines) {
    for (const segment of match(line)) {
      if (segment.entry !== undefined) counts[segment.entry]!++
    }
  }
  return counts
}
