<script setup lang="ts">
/**
 * Library (home page, client-rendered): every track of the user, with
 * search, genre, subgenre, mastering, version (draft/final) and playlist filters
 * and sorting, all applied in the browser (the whole library is loaded at once).
 * Playing a track uses the filtered list as the queue. On phones the six
 * choices sit in a Filters panel opened from beside the search box (in the
 * page they would take about a third of the screen), the button counting the
 * active ones; while anything filters the list, the subtitle says how much
 * it shows ("12 of 24 tracks").
 *
 * "Upload" (the upload page, a sub-page of the library) sits beside
 * "Select": adding tracks is the library's own action, as "New playlist" is
 * the Playlists page's, so it is not in the header with the sections.
 *
 * "Select" turns on selection mode: tick tracks (e.g. the versions of a
 * song), then act on all of them at once: mark as final, add to a
 * playlist, "Share for feedback" (a new unlisted group of versions, listed
 * on the Versions page, whose link is copied), delete. On touch screens a
 * long press on a row turns it on too, with that track ticked; the ✕ that
 * leads the selection bar ends it, within reach where "Done" (at the top)
 * is not once the list is scrolled.
 */
import type { LibraryTrack, TrackStatus, TrackSummary } from '~~/shared/types/track'
import { playlistsApi, tracksApi } from '~/services/api'
import { feedbackPlaylistTitle } from '~/lib/feedback-playlist'
import { withPlaylistMembership } from '~/lib/library-filter'
import { readLibrary } from '~/lib/library-request'
import { mapSettled } from '~/lib/concurrency'

usePageTitle('Library')

const player = usePlayerStore()
const toast = useToast()
const { trackGenreLabel, trackGenrePath } = useGenres()

// The library (newest first); empty while it loads. Shared with the saved-queue restore when both ask at once.
const { data: tracks, status, error, refresh } = await useAsyncData('tracks', () => readLibrary(), {
  default: () => [] as LibraryTrack[],
})

// --- Search and filters ----------------------------------------------------------
const {
  search,
  genre: genreFilter,
  subgenre: subgenreFilter,
  mastered: masteredFilter,
  status: statusFilter,
  playlist: playlistFilter,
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
} = useLibraryFilters(tracks)

const { addToPlaylistMenu } = usePlaylists()
// A playlist gained or lost tracks while the library is open ("Add to playlist", a new playlist):
// the filter follows without a reload. `sync`: two additions answering at once are both applied.
watch(usePlaylistMembership(), (change) => {
  if (change) tracks.value = withPlaylistMembership(tracks.value, change.playlistId, change.trackIds && new Set(change.trackIds))
}, { flush: 'sync' })

/** A track's genre for its row: the most specific name, and the path on hover. */
function genreOf(track: TrackSummary) {
  const label = trackGenreLabel(track)
  return label ? { label, path: trackGenrePath(track) ?? label } : null
}

// --- Filters panel (phones) --------------------------------------------------------
/** The Filters panel is open. */
const filtersOpen = ref(false)
// The Android back button closes the panel first.
useCloseOnBack(filtersOpen, () => {
  filtersOpen.value = false
})

// --- Actions ---------------------------------------------------------------------
/** Plays (or toggles) a track; "next"/"previous" follow what is on screen. */
function onPlay(track: TrackSummary) {
  void player.playTrack(track, filtered.value)
}

/** Puts updated tracks in place in the list (same order). */
function replaceTracks(updated: TrackSummary[]) {
  const byId = new Map(updated.map(t => [t.id, t]))
  // An update does not say which playlists hold the track: the library's copy stays.
  tracks.value = tracks.value.map(t => byId.has(t.id) ? { ...byId.get(t.id)!, playlistIds: t.playlistIds } : t)
}

/**
 * Marks tracks as draft or final (one PATCH each, a few at a time). Tracks
 * that fail keep their old status; the toast says how it went.
 */
async function setStatus(ids: string[], status: TrackStatus) {
  // Each update on its own: one failure does not stop the others.
  const results = await mapSettled(ids, id => tracksApi.update(id, { status }))
  replaceTracks(results.flatMap(r => (r.status === 'fulfilled' ? [r.value] : [])))
  const failed = results.filter(r => r.status === 'rejected').length
  const done = ids.length - failed
  const what = status === 'final' ? 'final' : 'draft'
  if (done) toast.add({ title: done === 1 ? `Marked as ${what}` : `${pluralize(done, 'track')} marked as ${what}`, icon: 'i-lucide-check', color: 'success' })
  if (failed) toast.add({ title: `${failed} not updated`, description: 'Try again', color: 'error' })
}

// --- Selection mode ----------------------------------------------------------------
const { selecting, selectedIds, selectedTracks, selectAllState, toggleAll, stopSelecting, selectByLongPress } = useTrackSelection(filtered)

/** Titles named in the bulk delete question; the rest are counted. */
const DELETE_NAMED = 3
/**
 * The bulk delete question: the first few titles, then how many more (all of
 * them would make an unreadable wall of text after "Select all", rebuilt at every tick).
 */
const deleteDescription = computed(() => {
  const named = selectedTracks.value.slice(0, DELETE_NAMED).map(t => `“${t.title}”`).join(', ')
  const rest = selectedTracks.value.length - DELETE_NAMED
  return `${named}${rest > 0 ? ` and ${pluralize(rest, 'other track')}` : ''} will be permanently deleted, with their files.`
})

// The Versions page's list, which "Share for feedback" adds to.
const versionGroups = usePlaylistList('versions')
const { shareLink } = useShareLink()

/** "Add to playlist" menu of the selection: a new playlist, or an existing one. */
const selectionPlaylistMenu = computed(() => addToPlaylistMenu(() => selectedIds.value))

/** Creating the group of versions (spinner on the button). */
const sharing = useAsyncTask()

/**
 * "Share for feedback": a new unlisted group of versions (a playlist whose
 * purpose is 'versions', kept apart from the curated playlists) with the selected
 * tracks, named after them ("Night drive – versions"), and its link shared
 * (the share sheet on touch screens, copied elsewhere; if the sheet is
 * refused because the request took too long after the tap, it is copied).
 * Friends open one link and hear every version in a row, drafts marked
 * "Work in progress".
 */
async function shareForFeedback() {
  const chosen = selectedTracks.value
  if (!chosen.length) return
  await sharing.run(async () => {
    const playlist = await playlistsApi.create({
      title: feedbackPlaylistTitle(chosen.map(t => t.title)),
      purpose: 'versions',
      visibility: 'unlisted',
      trackIds: chosen.map(t => t.id),
    })
    // The Versions page sees it at once.
    versionGroups.remember(playlist)
    await shareLink(playlist.id, 'playlist', playlist.title)
    stopSelecting()
  }, 'Could not create the group of versions')
}

/** The bulk delete confirmation is open. */
const bulkDeleteOpen = ref(false)
/** The bulk delete is running (spinner in the dialog). */
const bulkDeleting = ref(false)

/**
 * Deletes every selected track (one request each, a few at a time). Deleted
 * tracks leave the list and the player queue; failures stay selected so
 * they can be retried.
 */
async function confirmBulkDelete() {
  const chosen = selectedTracks.value
  bulkDeleting.value = true
  // Each deletion on its own: one failure does not stop the others.
  const results = await mapSettled(chosen, t => tracksApi.remove(t.id))
  // The ids that were deleted, as a set: the library and the queue are each filtered in one pass
  // (looking each track up in a list would cost millions of comparisons for a few thousand tracks).
  const deleted = new Set(chosen.filter((_, i) => results[i]!.status === 'fulfilled').map(t => t.id))
  player.removeTracks(deleted)
  tracks.value = tracks.value.filter(t => !deleted.has(t.id))
  bulkDeleting.value = false
  bulkDeleteOpen.value = false
  const failed = chosen.length - deleted.size
  if (deleted.size) toast.add({ title: deleted.size === 1 ? 'Track deleted' : `${pluralize(deleted.size, 'track')} deleted`, icon: 'i-lucide-trash-2' })
  if (failed) toast.add({ title: `${failed} not deleted`, description: 'They are still selected: try again', color: 'error' })
  else stopSelecting()
}

/** Track waiting for the delete confirmation (the dialog is open while set). */
const toDelete = ref<TrackSummary | null>(null)
/** The delete request (spinner in the dialog). */
const deleting = useAsyncTask()
/** The confirmation dialog is open while a track is waiting to be deleted; closing it cancels. */
const deleteOpen = computed({
  get: () => toDelete.value !== null,
  set: (open) => {
    if (!open) toDelete.value = null
  },
})

/** Deletes the track, drops it from the player queue and from the list. */
async function confirmDelete() {
  const track = toDelete.value
  if (!track) return
  await deleting.run(async () => {
    await tracksApi.remove(track.id)
    player.removeTrack(track.id)
    tracks.value = tracks.value.filter(t => t.id !== track.id)
    toast.add({ title: 'Track deleted', description: track.title, icon: 'i-lucide-trash-2' })
    toDelete.value = null
  }, 'Delete failed')
}
</script>

<template>
  <UContainer
    class="py-6 sm:py-8"
    :class="{ 'max-sm:pb-32': selecting }"
  >
    <!-- On a phone or tablet, once: the invitation to install the app -->
    <InstallAppBanner />

    <!-- Title, track count, Upload and the selection mode switch -->
    <div class="mb-6 flex items-end justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">
          Your library
        </h1>
        <p
          class="text-sm text-muted"
          data-testid="library-count"
        >
          {{ countLabel }}
        </p>
      </div>
      <!--
        Upload, then Select (Done while selecting, when Upload makes way). On phones Upload is its
        icon alone: with its name the row does not fit a 375px screen. The empty library offers
        "Upload tracks" in its own place.
      -->
      <div
        v-if="tracks.length"
        class="flex shrink-0 items-center gap-2"
      >
        <template v-if="!selecting">
          <UButton
            to="/tracks/new"
            icon="i-lucide-upload"
            label="Upload"
            class="hidden sm:inline-flex"
          />
          <IconButton
            to="/tracks/new"
            icon="i-lucide-upload"
            label="Upload tracks"
            class="sm:hidden"
          />
        </template>
        <UButton
          :label="selecting ? 'Done' : 'Select'"
          :icon="selecting ? 'i-lucide-x' : 'i-lucide-list-checks'"
          color="neutral"
          variant="subtle"
          data-testid="select-mode"
          @click="selecting ? stopSelecting() : (selecting = true)"
        />
      </div>
    </div>

    <!-- The library could not be loaded -->
    <UAlert
      v-if="error"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="Could not load the library"
      :description="getErrorMessage(error)"
      :actions="[{ label: 'Retry', onClick: () => refresh() }]"
      class="mb-6"
    />

    <template v-else-if="status === 'pending' && tracks.length === 0">
      <!-- Loading skeleton -->
      <div class="space-y-3">
        <div
          v-for="n in 6"
          :key="n"
          class="flex items-center gap-3 px-2"
        >
          <USkeleton class="size-12 rounded-md" />
          <div class="flex-1 space-y-2">
            <USkeleton class="h-4 w-1/3" />
            <USkeleton class="h-3 w-1/4" />
          </div>
        </div>
      </div>
    </template>

    <!-- Empty library: invitation to upload -->
    <UEmpty
      v-else-if="tracks.length === 0"
      icon="i-lucide-library"
      title="Your library is empty"
      description="Upload your tracks: title, cover and duration are read from the files automatically."
      :actions="[{ label: 'Upload tracks', icon: 'i-lucide-upload', to: '/tracks/new' }]"
      class="py-16"
    />

    <template v-else>
      <!--
        Search, genre, subgenre, mastering, version and playlist filters, sort order. One row only
        from `2xl`: the filters have fixed widths, and below that the search box would get what they
        leave, down to its icon alone (58px) at 1280px. Below `2xl` the search box has a row of its
        own, the filters under it, three across from `md` (six do not fit their names at 1024px), six
        from `xl`. On phones, where they would take about a third of the screen, they move into the
        Filters panel (below), opened by a button beside the search box; so on a phone on its side
        too, as wide as a tablet but too short for two rows of filters (`roomy`, main.css).
        `roomy:max-2xl:grid` leaves `2xl:flex` alone in setting the display from `2xl`, whatever
        order the two variants take in the CSS.
      -->
      <div class="mb-4 flex flex-col gap-2 2xl:flex-row 2xl:items-center">
        <!-- The search box, and the Filters button on phones and short screens (with the number of active filters) -->
        <div class="flex gap-2 2xl:contents">
          <UInput
            v-model="search"
            icon="i-lucide-search"
            placeholder="Search title, composers, album…"
            class="min-w-0 flex-1 2xl:max-w-xs"
            aria-label="Search the library"
          />
          <UButton
            icon="i-lucide-sliders-horizontal"
            label="Filters"
            color="neutral"
            variant="outline"
            :aria-label="activeChoices ? `Filters, ${activeChoices} active` : 'Filters'"
            class="roomy:hidden 2xl:hidden"
            data-testid="filters-open"
            @click="filtersOpen = true"
          >
            <template
              v-if="activeChoices"
              #trailing
            >
              <UBadge
                :label="activeChoices"
                size="sm"
                data-testid="filters-count"
              />
            </template>
          </UButton>
        </div>
        <LibraryFilters
          v-model:genre="genreFilter"
          v-model:subgenre="subgenreFilter"
          v-model:mastered="masteredFilter"
          v-model:status="statusFilter"
          v-model:playlist="playlistFilter"
          v-model:sort="sort"
          :genre-options="genreOptions"
          :subgenre-options="subgenreOptions"
          :playlist-options="playlistOptions"
          class="hidden gap-2 roomy:max-2xl:grid md:grid-cols-3 xl:grid-cols-6 2xl:flex 2xl:flex-wrap"
        />
      </div>

      <!-- Phones and short screens: the filters and the sort order in a panel from the bottom of the screen -->
      <USlideover
        v-model:open="filtersOpen"
        side="bottom"
        title="Filters"
        description="Genre, subgenre, mastering, version, playlist and sort order."
        :ui="{ footer: 'pb-[max(1rem,env(safe-area-inset-bottom))]' }"
      >
        <template #body>
          <LibraryFilters
            v-model:genre="genreFilter"
            v-model:subgenre="subgenreFilter"
            v-model:mastered="masteredFilter"
            v-model:status="statusFilter"
            v-model:playlist="playlistFilter"
            v-model:sort="sort"
            :genre-options="genreOptions"
            :subgenre-options="subgenreOptions"
            :playlist-options="playlistOptions"
            class="grid gap-3"
          />
        </template>
        <!-- Clear, and back to the list with what it now holds -->
        <template #footer>
          <UButton
            label="Clear"
            color="neutral"
            variant="ghost"
            :disabled="!activeChoices"
            data-testid="filters-clear"
            @click="clearChoices"
          />
          <UButton
            :label="`Show ${pluralize(filtered.length, 'track')}`"
            class="ml-auto"
            data-testid="filters-done"
            @click="filtersOpen = false"
          />
        </template>
      </USlideover>

      <LibrarySelectionBar
        v-if="selecting"
        :count="selectedIds.length"
        :select-all="selectAllState"
        :playlist-menu="selectionPlaylistMenu"
        :sharing="sharing.running"
        @close="stopSelecting"
        @toggle-all="toggleAll"
        @final="setStatus(selectedIds, 'final')"
        @feedback="shareForFeedback"
        @delete="bulkDeleteOpen = true"
      />

      <UCard
        :ui="{ body: 'p-0 sm:p-0' }"
        variant="outline"
      >
        <!-- The tracks; playing, deleting, status changes and selection are handled here -->
        <TrackList
          v-if="filtered.length"
          v-model:selected="selectedIds"
          :tracks="filtered"
          :genre-of="genreOf"
          :selectable="selecting"
          @select="selectByLongPress"
          @play="onPlay"
          @delete="toDelete = $event"
          @status="(track, status) => setStatus([track.id], status)"
        />
        <!-- Filters match nothing -->
        <UEmpty
          v-else
          icon="i-lucide-search-x"
          title="No results"
          :actions="hasFilters ? [{ label: 'Clear filters', variant: 'subtle', onClick: resetFilters }] : []"
          class="py-12"
        />
      </UCard>
    </template>

    <!-- Delete confirmation -->
    <ConfirmDialog
      v-model:open="deleteOpen"
      title="Delete this track?"
      :description="toDelete ? `“${toDelete.title}” and its files will be permanently deleted.` : undefined"
      confirm-label="Delete"
      :loading="deleting.running"
      @confirm="confirmDelete"
    />

    <!-- Bulk delete confirmation (selection mode) -->
    <ConfirmDialog
      v-model:open="bulkDeleteOpen"
      :title="selectedIds.length === 1 ? 'Delete this track?' : `Delete ${selectedIds.length} tracks?`"
      :description="deleteDescription"
      confirm-label="Delete"
      :loading="bulkDeleting"
      @confirm="confirmBulkDelete"
    />
  </UContainer>
</template>
