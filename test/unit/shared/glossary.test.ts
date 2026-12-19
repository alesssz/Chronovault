/**
 * Finding a glossary's terms in the lyrics: whole words, any case, the longest
 * term first, section headers left alone; the counts the editor shows.
 */
import { describe, expect, it } from 'vitest'
import type { GlossaryEntry } from '~~/shared/types/track'
import { countGlossaryTerms, glossaryMatcher, shownLyricLines } from '~~/shared/utils/glossary'

/** A glossary of these terms (the translations do not matter here). */
function glossaryOf(...terms: string[]): GlossaryEntry[] {
  return terms.map(term => ({ term, language: null, translation: '…', note: null }))
}

describe('glossaryMatcher', () => {
  it('splits a line into text and terms, keeping every character', () => {
    const match = glossaryMatcher(glossaryOf('*harjaz', 'Quintili Vare'))
    expect(match('The *harjaz waits, Quintili Vare!')).toEqual([
      { text: 'The ' },
      { text: '*harjaz', entry: 0 },
      { text: ' waits, ' },
      { text: 'Quintili Vare', entry: 1 },
      { text: '!' },
    ])
  })

  it('matches whole words only, in any case, Greek included', () => {
    const match = glossaryMatcher(glossaryOf('rex', 'μολὼν λαβέ'))
    expect(match('Rexit the REX')).toEqual([{ text: 'Rexit the ' }, { text: 'REX', entry: 0 }])
    expect(match('ΜΟΛῺΝ ΛΑΒΈ')).toEqual([{ text: 'ΜΟΛῺΝ ΛΑΒΈ', entry: 1 }])
  })

  it('finds a typed term in lyrics that write its accent as a separate mark', () => {
    // "Hāligar" typed (ā, one character) and read from a file's tags (a + U+0304).
    const match = glossaryMatcher(glossaryOf('Hāligar Hain'))
    expect(match('Ha\u0304ligar Hain, wiz standam')).toEqual([{ text: 'Hāligar Hain', entry: 0 }, { text: ', wiz standam' }])
  })

  it('takes the longer of two overlapping terms, and any spacing inside a phrase', () => {
    const match = glossaryMatcher(glossaryOf('legiones', 'legiones redde'))
    expect(match('legiones   redde, legiones')).toEqual([
      { text: 'legiones   redde', entry: 1 },
      { text: ', ' },
      { text: 'legiones', entry: 0 },
    ])
  })

  it('reads a term\'s special characters as written', () => {
    const match = glossaryMatcher(glossaryOf('(a+b)?'))
    expect(match('so (a+b)? then')).toEqual([{ text: 'so ' }, { text: '(a+b)?', entry: 0 }, { text: ' then' }])
    expect(match('so aab then')).toEqual([{ text: 'so aab then' }])
  })

  it('leaves section headers, empty lines and an empty glossary alone', () => {
    expect(glossaryMatcher(glossaryOf('Chorus'))('[Chorus]')).toEqual([{ text: '[Chorus]' }])
    expect(glossaryMatcher(glossaryOf('rex'))('')).toEqual([{ text: '' }])
    expect(glossaryMatcher(glossaryOf(' '))('rex')).toEqual([{ text: 'rex' }])
  })
})

describe('shownLyricLines', () => {
  it('gives the synced lines when there are any, without their headers, else the plain text\'s', () => {
    const synced = [{ time: 0, text: '[Chorus]', section: true }, { time: 1, text: 'Ave' }]
    expect(shownLyricLines(synced, 'Plain')).toEqual(['Ave'])
    expect(shownLyricLines([], 'One\nTwo')).toEqual(['One', 'Two'])
    expect(shownLyricLines(null, null)).toEqual([''])
  })
})

describe('countGlossaryTerms', () => {
  it('counts each entry in every line, 0 for one not found', () => {
    const glossary = glossaryOf('legiones redde', '*wulfaz', 'rex')
    const lines = ['Quintili Vare, legiones redde!', 'The *wulfaz howls', 'legiones redde!']
    expect(countGlossaryTerms(glossary, lines)).toEqual([2, 1, 0])
  })
})
