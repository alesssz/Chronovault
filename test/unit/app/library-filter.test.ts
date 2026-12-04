/**
 * The library's search, filters and sort (app/lib/library-filter.ts), the
 * playlist filter's options, and each track's playlists kept current after a
 * playlist changes.
 */
import { describe, expect, it } from 'vitest'
import type { LibraryTrack } from '~~/shared/types/track'
import { filterLibrary, NO_PLAYLIST, playlistFilterOptions, withPlaylistMembership, type LibraryFilters } from '~/lib/library-filter'

/** A library track: a final, unmastered track in no playlist unless told otherwise. */
function track(id: string, overrides: Partial<LibraryTrack> = {}): LibraryTrack {
  return {
    id, title: id, composers: null, album: null, year: null, genreId: null, subgenreId: null, mastered: false,
    visibility: 'private', status: 'final', durationSeconds: 60, hasLyrics: false, hasSyncedLyrics: false,
    syncNeedsReview: false, coverUrl: null, createdAt: '2026-12-04T10:00:00Z', updatedAt: '2026-12-04T10:00:00Z',
    playlistIds: [],
    ...overrides,
  }
}

/** No filter: the whole library, newest first. */
const NONE: LibraryFilters = { search: '', genre: 'all', subgenre: 'all', mastered: 'all', status: 'all', playlist: 'all', sort: 'recent' }

/** The ids of what the filters let through, in order. */
const ids = (tracks: LibraryTrack[], filters: Partial<LibraryFilters>) => filterLibrary(tracks, { ...NONE, ...filters }).map(t => t.id)

describe('filterLibrary', () => {
  const library = [
    track('Rain', { playlistIds: ['p1'], genreId: 'g1', subgenreId: 's1', mastered: true }),
    track('Neon', { playlistIds: ['p1', 'p2'], status: 'draft', composers: 'Àda' }),
    track('Dust', { album: 'Early' }),
  ]

  it('shows everything, newest first, when nothing filters', () => {
    expect(ids(library, {})).toEqual(['Rain', 'Neon', 'Dust'])
  })

  it('shows one playlist\'s tracks, or the tracks in none', () => {
    expect(ids(library, { playlist: 'p1' })).toEqual(['Rain', 'Neon'])
    expect(ids(library, { playlist: 'p2' })).toEqual(['Neon'])
    expect(ids(library, { playlist: NO_PLAYLIST })).toEqual(['Dust'])
  })

  it('combines the playlist with the other filters', () => {
    expect(ids(library, { playlist: 'p1', status: 'draft' })).toEqual(['Neon'])
    expect(ids(library, { playlist: 'p1', mastered: 'yes' })).toEqual(['Rain'])
    expect(ids(library, { playlist: 'p1', mastered: 'no' })).toEqual(['Neon'])
    expect(ids(library, { playlist: NO_PLAYLIST, genre: 'g1' })).toEqual([])
    expect(ids(library, { genre: 'g1', subgenre: 's1' })).toEqual(['Rain'])
    expect(ids(library, { genre: 'g1', subgenre: 'other' })).toEqual([])
  })

  it('searches title, composers and album, ignoring case', () => {
    expect(ids(library, { search: 'àda' })).toEqual(['Neon'])
    expect(ids(library, { search: 'EARLY' })).toEqual(['Dust'])
    expect(ids(library, { search: 'rain', playlist: NO_PLAYLIST })).toEqual([])
  })

  it('sorts by title without reordering the library itself', () => {
    expect(ids(library, { sort: 'title' })).toEqual(['Dust', 'Neon', 'Rain'])
    expect(library.map(t => t.id)).toEqual(['Rain', 'Neon', 'Dust'])
  })
})

describe('playlistFilterOptions', () => {
  it('offers every track, the tracks in no playlist, then the playlists holding tracks by title', () => {
    const playlists = [
      { id: 'p1', title: 'Road' },
      { id: 'p2', title: 'empty' },
      { id: 'p3', title: 'Calm' },
    ]
    const tracks = [track('a', { playlistIds: ['p1', 'p3'] }), track('b', { playlistIds: ['p1'] })]

    expect(playlistFilterOptions(playlists, tracks)).toEqual([
      { label: 'All playlists', value: 'all' },
      { label: 'In no playlist', value: NO_PLAYLIST },
      { label: 'Calm', value: 'p3' },
      { label: 'Road', value: 'p1' },
    ])
  })
})

describe('withPlaylistMembership', () => {
  const library = [track('a', { playlistIds: ['p1'] }), track('b'), track('c', { playlistIds: ['p2', 'p1'] })]

  it('lists the playlist on the tracks it now holds, and drops it from the others', () => {
    const next = withPlaylistMembership(library, 'p1', new Set(['b', 'c']))
    expect(next.map(t => t.playlistIds)).toEqual([[], ['p1'], ['p2', 'p1']])
    // Unchanged tracks stay the same objects; the library passed in is not touched.
    expect(next[2]).toBe(library[2])
    expect(library[0]!.playlistIds).toEqual(['p1'])
  })

  it('drops a deleted playlist from every track', () => {
    expect(withPlaylistMembership(library, 'p1', null).map(t => t.playlistIds)).toEqual([[], [], ['p2']])
  })
})
