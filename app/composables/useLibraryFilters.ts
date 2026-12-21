import type { Ref } from 'vue'
import type { LibraryTrack, TrackStatus } from '~~/shared/types/track'
import { filterLibrary, playlistFilterOptions } from '~/lib/library-filter'

/**
 * The library's search, filters and sort order, applied in the browser to `tracks` (the whole
 * library is loaded at once): what each filter offers, the tracks they leave, and the counts the
 * page shows.
 */
export function useLibraryFilters(tracks: Ref<LibraryTrack[]>) {
  const { genres } = useGenres()
  const { playlists } = usePlaylists()

  const search = ref('')
  /** Genre id, or 'all'. */
  const genre = ref<string>('all')
  /** Subgenre id (one of the chosen genre's), or 'all'. */
  const subgenre = ref<string>('all')
  // Another genre: the subgenre chosen belonged to the old one.
  watch(genre, () => {
    subgenre.value = 'all'
  })
  /** Mastered tracks only, not mastered only, or both. */
  const mastered = ref<'all' | 'yes' | 'no'>('all')
  /** Final versions only, drafts only, or both. */
  const status = ref<'all' | TrackStatus>('all')
  /** A playlist's id, the tracks in no playlist (NO_PLAYLIST), or 'all'. */
  const playlist = ref<string>('all')
  /** Newest first (as the API returns them) or by title. */
  const sort = ref<'recent' | 'title'>('recent')

  /** Only genres that at least one track uses. */
  const genreOptions = computed(() => [
    { label: 'All genres', value: 'all' },
    ...genres.value
      .filter(g => tracks.value.some(t => t.genreId === g.id))
      .map(g => ({ label: g.name, value: g.id })),
  ])

  /** The chosen genre's subgenres that at least one track uses ("All subgenres" alone without a genre). */
  const subgenreOptions = computed(() => [
    { label: 'All subgenres', value: 'all' },
    ...(genres.value.find(g => g.id === genre.value)?.subgenres ?? [])
      .filter(s => tracks.value.some(t => t.subgenreId === s.id))
      .map(s => ({ label: s.name, value: s.id })),
  ])

  /** "All playlists", "In no playlist", then the playlists holding tracks, by title. */
  const playlistOptions = computed(() => playlistFilterOptions(playlists.value, tracks.value))

  /** Tracks matching the search (title, composers, album) and filters, in the chosen order. */
  const filtered = computed(() => filterLibrary(tracks.value, {
    search: search.value,
    genre: genre.value,
    subgenre: subgenre.value,
    mastered: mastered.value,
    status: status.value,
    playlist: playlist.value,
    sort: sort.value,
  }))

  /** A filter is active: the empty state offers to clear them. */
  const hasFilters = computed(() => !!search.value || [genre.value, mastered.value, status.value, playlist.value].some(v => v !== 'all'))

  /** "12 of 24 tracks" while the search or a filter hides some, else "24 tracks". */
  const countLabel = computed(() => hasFilters.value
    ? `${filtered.value.length} of ${pluralize(tracks.value.length, 'track')}`
    : pluralize(tracks.value.length, 'track'))

  /** How many of genre, subgenre, mastering, version and playlist filter the list (the number on the Filters button). */
  const activeChoices = computed(() => [genre.value, subgenre.value, mastered.value, status.value, playlist.value].filter(v => v !== 'all').length)

  /** The Filters panel's "Clear": genre, subgenre, mastering, version and playlist back to all (the search and the sort order stay). */
  function clearChoices() {
    genre.value = 'all'
    subgenre.value = 'all'
    mastered.value = 'all'
    status.value = 'all'
    playlist.value = 'all'
  }

  /** "Clear filters" (the sort order is kept). */
  function resetFilters() {
    search.value = ''
    clearChoices()
  }

  return {
    search,
    genre,
    subgenre,
    mastered,
    status,
    playlist,
    sort,
    genreOptions,
    subgenreOptions,
    playlistOptions,
    filtered,
    hasFilters,
    countLabel,
    activeChoices,
    clearChoices,
    resetFilters,
  }
}
