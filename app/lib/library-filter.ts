import type { PlaylistSummary } from '~~/shared/types/playlist'
import type { LibraryTrack, TrackStatus } from '~~/shared/types/track'
import { foldCase } from '~~/shared/utils/text'

/**
 * The library's search, filters and sort order (pages/index.vue), applied in
 * the browser to the whole library; and keeping each track's playlists
 * current after a playlist changes, so the playlist filter needs no reload.
 */

/** The playlist filter's value for the tracks in no curated playlist ('all' shows every track, an id one playlist's). */
export const NO_PLAYLIST = 'none'

/** What the library shows: each filter is 'all' when it filters nothing. */
export interface LibraryFilters {
  /** Matched against title, composers and album, ignoring case. */
  search: string
  /** Genre id, or 'all'. */
  genre: string
  /** Subgenre id, or 'all'. */
  subgenre: string
  /** Mastered tracks only, not mastered only, or both. */
  mastered: 'all' | 'yes' | 'no'
  /** Final versions only, drafts only, or both. */
  status: 'all' | TrackStatus
  /** A playlist's id, NO_PLAYLIST, or 'all'. */
  playlist: string
  /** Newest first (as the API returns them) or by title. */
  sort: 'recent' | 'title'
}

/** The tracks matching the search and every filter, in the chosen order. */
export function filterLibrary<T extends LibraryTrack>(tracks: T[], filters: LibraryFilters): T[] {
  const q = foldCase(filters.search)
  const list = tracks.filter((t) => {
    if (filters.genre !== 'all' && t.genreId !== filters.genre) return false
    if (filters.subgenre !== 'all' && t.subgenreId !== filters.subgenre) return false
    if (filters.mastered !== 'all' && t.mastered !== (filters.mastered === 'yes')) return false
    if (filters.status !== 'all' && t.status !== filters.status) return false
    if (filters.playlist === NO_PLAYLIST ? t.playlistIds.length > 0 : filters.playlist !== 'all' && !t.playlistIds.includes(filters.playlist)) return false
    if (!q) return true
    return [t.title, t.composers, t.album].some(v => v && foldCase(v).includes(q))
  })
  return filters.sort === 'title'
    ? [...list].sort((a, b) => a.title.localeCompare(b.title, 'en'))
    : list
}

/**
 * The playlist filter's options: every track, the tracks in no playlist, then
 * the playlists holding at least one track (an empty one would only empty the
 * list), by title.
 */
export function playlistFilterOptions(playlists: Pick<PlaylistSummary, 'id' | 'title'>[], tracks: LibraryTrack[]): { label: string, value: string }[] {
  const used = new Set(tracks.flatMap(t => t.playlistIds))
  return [
    { label: 'All playlists', value: 'all' },
    { label: 'In no playlist', value: NO_PLAYLIST },
    ...playlists
      .filter(p => used.has(p.id))
      .sort((a, b) => a.title.localeCompare(b.title, 'en'))
      .map(p => ({ label: p.title, value: p.id })),
  ]
}

/**
 * The library with one playlist's membership brought up to date: the tracks
 * in `trackIds` list the playlist, the others do not (null: it was deleted).
 * Tracks whose membership did not change are kept as they are.
 */
export function withPlaylistMembership<T extends LibraryTrack>(tracks: T[], playlistId: string, trackIds: ReadonlySet<string> | null): T[] {
  return tracks.map((t) => {
    const listed = t.playlistIds.includes(playlistId)
    const member = trackIds?.has(t.id) ?? false
    if (listed === member) return t
    return { ...t, playlistIds: member ? [...t.playlistIds, playlistId] : t.playlistIds.filter(id => id !== playlistId) }
  })
}
