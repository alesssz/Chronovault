<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ComponentPublicInstance } from 'vue'
import { useWindowVirtualizer } from '@tanstack/vue-virtual'
import type { TrackStatus, TrackSummary } from '~~/shared/types/track'
import { sharePagePath } from '~~/shared/utils/share-paths'
import { HAPTIC, haptic } from '~/lib/haptics'

/**
 * The library list: cover (play/pause on click), title (play, or open the
 * full-screen view for the current track), composers, a "Draft" badge,
 * genre, icons (mastered; lyrics, synced, or synced but to check after a
 * replaced audio; visibility), duration and the "⋮" menu: Edit, Download,
 * Add to playlist, Add to group (drafts, once there is one), Mark as final/draft,
 * Copy share link / Open share page, Delete.
 * Playing, deleting and status changes are delegated to the page through events.
 *
 * Selection mode (`selectable`): each row gets a checkbox, and clicking the
 * title toggles it instead of playing; the cover still plays, so versions
 * can be listened to while choosing. The page owns the selected ids
 * (`v-model:selected`) and the actions on them. On touch screens a long
 * press on a row asks for it to be selected (`select`), turning selection
 * mode on, with a short vibration, as photo galleries do: phone users try
 * that first, and "Select" is out of reach once the list is scrolled.
 *
 * Virtual scroll: only the rows on screen (and a margin around them) are in
 * the page, so a library of thousands of tracks scrolls as lightly as one
 * of twenty. The list keeps the height of all its rows, so the page scrolls
 * (and comes back to where it was) as if they were all there; every row
 * measures its real height as it appears. Everything else works on the
 * whole list: search, filters and sorting (the page), "select
 * all", and playing from a row with the visible list as the queue. The
 * browser's own find (Ctrl+F) only sees the rows in the page: the library
 * has its own search. Screen readers hear each row's place in the whole
 * list (`aria-posinset` / `aria-setsize`).
 */
const props = defineProps<{
  /** Already filtered and sorted by the page. */
  tracks: TrackSummary[]
  /** A track's genre: the most specific name (its subgenre, else its genre) and the path (`Metal › Thrash Metal`); null for none. */
  genreOf: (track: TrackSummary) => { label: string, path: string } | null
  /** Show checkboxes (selection mode). */
  selectable?: boolean
}>()

/** Ids of the selected tracks (selection mode). */
const selected = defineModel<string[]>('selected', { default: () => [] })

const emit = defineEmits<{
  /** Play this track with the visible list as the queue (or toggle it). */
  play: [track: TrackSummary]
  /** Ask for confirmation, then delete (the page owns the dialog). */
  delete: [track: TrackSummary]
  /** Mark the track as draft or final (the page saves it). */
  status: [track: TrackSummary, status: TrackStatus]
  /** Long press (touch): select this track, turning selection mode on. */
  select: [track: TrackSummary]
}>()

/** The ticked ids as a set (looked up for every row drawn, at every change). */
const selectedSet = computed(() => new Set(selected.value))

/** The track's checkbox is ticked. */
function isSelected(track: TrackSummary): boolean {
  return selectedSet.value.has(track.id)
}

/** Ticks or unticks a track (a new array, so the page's v-model updates). */
function toggleSelected(track: TrackSummary): void {
  selected.value = isSelected(track)
    ? selected.value.filter(id => id !== track.id)
    : [...selected.value, track.id]
}

// Highlights the current track and opens the full-screen view.
const player = usePlayerStore()
// "Share link" (the device's share sheet on touch screens) or "Copy share link" in the menu.
const { shareLink, nativeShare } = useShareLink()
const { addToPlaylistMenu } = usePlaylists()
const { addToGroupMenu } = useVersionGroups()
// "Play next" / "Add to queue" in the menu.
const queue = useQueueActions()
// "Download": the file with its metadata written in.
const { download } = useTrackDownload()

/** The track is in the player, or being loaded into it. */
function isCurrent(track: TrackSummary) {
  return player.current?.id === track.id || (player.status === 'loading' && player.queue[player.index]?.id === track.id)
}

/** What a click on the cover does: its accessible name and its tooltip. */
function coverLabel(track: TrackSummary) {
  return isCurrent(track) && player.isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
}

/**
 * Clicking a track's name plays it; on the track already in the player
 * (playing or paused) it opens the full-screen view instead.
 * A track that failed to play is simply started again.
 */
function onTitleClick(track: TrackSummary) {
  // Selecting: the title is the big, easy target for the checkbox.
  if (props.selectable) toggleSelected(track)
  else if (isCurrent(track) && player.status !== 'error') player.setExpanded(true)
  else emit('play', track)
}

/**
 * "Add to group" (a new version joining the ones already shared), for a
 * draft: a final track is a version already chosen, not one to vote on.
 */
function groupItem(track: TrackSummary): DropdownMenuItem[] {
  if (track.status !== 'draft') return []
  const groups = addToGroupMenu(track.title, () => [track.id])
  return groups.length ? [{ label: 'Add to group', icon: PLAYLIST_PURPOSE_INFO.versions.icon, children: groups }] : []
}

// "Send to…": the dialog lives in the layout.
const { open: sendToFriends } = useSendToFriends()

/** The "⋮" menu of a row; groups are separated by dividers. */
function menuFor(track: TrackSummary): DropdownMenuItem[][] {
  return [
    queue.menuItems(track),
    [
      { label: 'Edit', icon: 'i-lucide-pencil', to: `/tracks/${track.id}/edit` },
      { label: 'Download', icon: 'i-lucide-download', onSelect: () => void download(track.id) },
      { label: 'Add to playlist', icon: 'i-lucide-list-plus', children: addToPlaylistMenu(() => [track.id]) },
      // To friends who joined, whatever the track's visibility (their Shared with me).
      { label: 'Send to…', icon: 'i-lucide-send', onSelect: () => sendToFriends({ kind: 'track', id: track.id, title: track.title }) },
      // Drafts only, and once a group exists: an empty submenu would be a dead end.
      ...groupItem(track),
      // Draft ⇄ final in one click (also a switch on the edit page).
      track.status === 'draft'
        ? { label: 'Mark as final', icon: 'i-lucide-circle-check', onSelect: () => emit('status', track, 'final') }
        : { label: 'Mark as draft', icon: 'i-lucide-flask-conical', onSelect: () => emit('status', track, 'draft') },
    ],
    // Private tracks have no public page.
    ...(track.visibility === 'private'
      ? []
      : [[
          {
            label: nativeShare.value ? 'Share link' : 'Copy share link',
            icon: 'i-lucide-share-2',
            onSelect: () => void shareLink(track.id, 'track', track.title),
          },
          { label: 'Open share page', icon: 'i-lucide-external-link', to: sharePagePath('track', track.id), target: '_blank' },
        ]]),
    [{ label: 'Delete', icon: 'i-lucide-trash-2', color: 'error', onSelect: () => emit('delete', track) }],
  ]
}

/** Genre names resolved once per render instead of in the template. */
const rows = computed(() => props.tracks.map(track => ({ track, genre: props.genreOf(track) })))

// --- Virtual scroll ---------------------------------------------------------------------
/** Rows drawn beyond the edges of the screen, so a quick scroll never shows a gap. */
const OVERSCAN = 10

/** The list: rows are placed inside it, from its top. */
const listEl = ref<HTMLElement | null>(null)
/**
 * Distance from the top of the page to the list (the filters and the toolbar
 * are above it): the virtualizer follows the window's scroll, so it counts
 * in page coordinates.
 */
const listTop = ref(0)

/**
 * A row's height before it is measured: the cover (3rem) and its padding
 * (2 × 0.625rem), plus the 1px border, at the page's current root size (17px
 * on phones, 20px from `sm`). Close to the real one, so the page's height
 * (and the scroll position restored when coming back) is right from the start.
 */
function estimateRowHeight(): number {
  // The root font size in px (20 on large screens, 17 on phones).
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  return Math.round(rem * 4.25) + 1
}

// The rows to draw for the current scroll position, out of all of them.
const virtualizer = useWindowVirtualizer(computed(() => ({
  count: rows.value.length,
  estimateSize: estimateRowHeight,
  overscan: OVERSCAN,
  scrollMargin: listTop.value,
  // Each row is its track: its measured height follows it through sorting and filtering.
  getItemKey: (index: number) => rows.value[index]!.track.id,
})))

/** The rows in the page: each with its track, its position in the whole list and its offset in the list. */
const visibleRows = computed(() => virtualizer.value.getVirtualItems().map(item => ({
  ...rows.value[item.index]!,
  index: item.index,
  top: item.start - listTop.value,
})))

/** Where the list starts on the page; again whenever something above it changes height. */
function measureListTop() {
  if (listEl.value) listTop.value = listEl.value.getBoundingClientRect().top + window.scrollY
}
// Measured once on screen, then whenever the page height changes (below).
onMounted(measureListTop)
// The page's height changes with whatever moves the list (filters wrapping, the selection bar).
useResizeObserver(() => document.body, measureListTop)

/** Lets the virtualizer measure a row's real height when it is drawn (and when it changes). */
function measureRow(el: Element | ComponentPublicInstance | null) {
  if (el instanceof Element) virtualizer.value.measureElement(el)
}

/**
 * The lyrics icon's tooltip and colour: plain lyrics muted, synced lyrics in
 * the primary colour, and synced lyrics to check (the audio was replaced
 * since they were synced) in the warning colour.
 */
function lyricsIcon(track: TrackSummary): { text: string, color: string } {
  if (!track.hasSyncedLyrics) return { text: 'Lyrics', color: 'text-muted' }
  if (track.syncNeedsReview) return { text: 'Synced lyrics · audio replaced, check the sync', color: 'text-warning' }
  return { text: 'Synced lyrics', color: 'text-primary' }
}

// --- Long press (touch screens) ---------------------------------------------------------
// One listener set on the list serves every row drawn. Not from the checkbox or the "⋮" menu,
// which keep their own taps.
useLongPress(listEl, {
  ignore: '[data-long-press-ignore]',
  onLongPress(element) {
    // The row pressed, by the track id it carries.
    const id = element.closest<HTMLElement>('[data-track-id]')?.dataset.trackId
    const track = id ? props.tracks.find(t => t.id === id) : undefined
    if (!track) return false
    haptic(HAPTIC.tick)
    emit('select', track)
  },
})
</script>

<template>
  <!--
    One row per track: checkbox (selection mode), cover (play), title, details, badges,
    duration, menu. Only the rows on screen are drawn (virtual scroll): the list keeps the
    height of all of them, and each drawn row sits at its place in it.
  -->
  <ul
    ref="listEl"
    class="relative"
    :style="{ height: `${virtualizer.getTotalSize()}px` }"
  >
    <!-- One row per track drawn: placed at its offset in the whole list (virtual scroll) -->
    <li
      v-for="{ track, genre, index, top } in visibleRows"
      :key="track.id"
      :ref="measureRow"
      :data-index="index"
      :aria-posinset="index + 1"
      :aria-setsize="rows.length"
      :data-track-id="track.id"
      class="group absolute inset-x-0 top-0 flex items-center gap-3 px-2 py-2.5 transition-colors [-webkit-touch-callout:none] hover:bg-elevated/50 pointer-coarse:select-none sm:px-3"
      :class="{
        'bg-primary/5': isCurrent(track) || (selectable && isSelected(track)),
        // A divider between rows (none under the last one: the card's own edge is there).
        'border-b border-default': index < rows.length - 1,
      }"
      :style="{ transform: `translateY(${top}px)` }"
      data-testid="track-row"
    >
      <!-- Selection mode: a checkbox per row -->
      <UCheckbox
        v-if="selectable"
        :model-value="isSelected(track)"
        :aria-label="`Select ${track.title}`"
        data-long-press-ignore
        data-testid="track-select"
        @update:model-value="toggleSelected(track)"
      />

      <!-- The cover plays the track: a tooltip names it, like the icon-only buttons -->
      <UTooltip
        :text="coverLabel(track)"
        :content="{ side: 'top' }"
      >
        <button
          type="button"
          class="relative size-12 shrink-0 cursor-pointer"
          :aria-label="coverLabel(track)"
          @click="emit('play', track)"
        >
          <TrackCover
            :url="track.coverUrl"
            :title="track.title"
          />
          <!--
            Play/pause overlay: always on for the current track; for the others it
            appears on hover or keyboard focus. Touch screens have no hover, so there only the
            current track has it: on every cover it would darken the whole list with the
            same icon, while a tap anywhere on the row plays already. Only keyboard focus
            (`:focus-visible`): a tap focuses the title too, and a row just ticked in selection
            mode would show play over its cover as if it were playing.
          -->
          <span
            class="absolute inset-0 flex items-center justify-center rounded-md bg-black/50 text-white transition-opacity"
            :class="isCurrent(track) ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-has-focus-visible:opacity-100'"
            data-testid="track-cover-overlay"
          >
            <UIcon
              v-if="isCurrent(track) && player.status === 'loading'"
              name="i-lucide-loader-circle"
              class="size-5 animate-spin"
            />
            <UIcon
              v-else
              :name="isCurrent(track) && player.isPlaying ? 'i-lucide-pause' : 'i-lucide-play'"
              class="size-5"
            />
          </span>
        </button>
      </UTooltip>

      <!-- Title and details: clicking plays the track (or selects it in selection mode) -->
      <button
        type="button"
        class="min-w-0 flex-1 cursor-pointer rounded-sm text-left"
        :title="selectable ? 'Select' : isCurrent(track) && player.status !== 'error' ? 'Open the player' : 'Play'"
        data-testid="track-title"
        @click="onTitleClick(track)"
      >
        <p
          class="font-medium"
          :class="{ 'text-primary': isCurrent(track) }"
        >
          <TrackTitle :title="track.title" />
        </p>
        <!-- Details line, led by a "Draft" badge on work-in-progress versions (here it never squeezes the title, on phones too) -->
        <p class="flex min-w-0 items-center gap-1.5 text-sm text-muted">
          <UBadge
            v-if="track.status === 'draft'"
            label="Draft"
            color="warning"
            variant="subtle"
            size="sm"
            class="shrink-0"
            data-testid="draft-badge"
          />
          <span class="truncate">{{ joinParts([track.composers, track.album, track.year]) || '—' }}</span>
        </p>
      </button>

      <!--
        From `md`: the genre, then the mastered, lyrics and visibility icons, in columns: the genre
        as plain text of a fixed width, each icon in a slot of its own (an empty one for a track
        without lyrics). As a badge as wide as its name, the genre would shift the icons from row to row.
        The most specific name (the subgenre, else the genre); the whole path on hover.
      -->
      <div class="hidden items-center gap-3 md:flex">
        <span
          class="w-28 truncate text-sm text-muted"
          :title="genre?.path"
          data-testid="track-genre"
        >{{ genre?.label }}</span>
        <div class="flex items-center gap-1.5">
          <UTooltip :text="track.mastered ? 'Mastered' : 'Not mastered'">
            <UIcon
              name="i-lucide-badge-check"
              class="size-4"
              :class="track.mastered ? 'text-success' : 'text-dimmed'"
            />
          </UTooltip>
          <span class="flex size-4">
            <UTooltip
              v-if="track.hasLyrics || track.hasSyncedLyrics"
              :text="lyricsIcon(track).text"
            >
              <UIcon
                name="i-lucide-mic-vocal"
                class="size-4"
                :class="lyricsIcon(track).color"
                data-testid="track-lyrics-icon"
              />
            </UTooltip>
          </span>
          <UTooltip :text="VISIBILITY_INFO[track.visibility].label">
            <UIcon
              :name="VISIBILITY_INFO[track.visibility].icon"
              class="size-4 text-muted"
            />
          </UTooltip>
        </div>
      </div>

      <!-- Duration -->
      <span class="hidden w-12 text-right text-sm tabular-nums text-muted sm:block">
        {{ formatTime(track.durationSeconds) }}
      </span>

      <!-- The row's actions menu -->
      <UDropdownMenu
        :items="menuFor(track)"
        :content="{ align: 'end' }"
      >
        <IconButton
          icon="i-lucide-ellipsis-vertical"
          color="neutral"
          variant="ghost"
          :label="`Actions for ${track.title}`"
          data-long-press-ignore
        />
      </UDropdownMenu>
    </li>
  </ul>
</template>
