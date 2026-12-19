<script setup lang="ts">
import type { SharedTrack } from '~~/shared/types/track'
import { ariaShortcut } from '~/lib/keyboard-shortcuts'
import { STORAGE_KEYS } from '~/lib/storage-keys'

/**
 * The player's full view of a track: cover, title, composers and details,
 * waveform, controls, description and lyrics. One component for two places,
 * so a track never looks one way in one and another in the other:
 * - the full-screen player (PlayerExpanded), over any page;
 * - a shared track's page (pages/t/[id].vue, `embedded`), where the page is
 *   the player: a visitor sees the track as its owner does in the full-screen
 *   view, without the owner's tools.
 *
 * Layouts:
 * - tablets and desktops (`md` and up): TrackShowcase, scrolling between
 *   the top bar and a bar with the controls, the waveform and (from `lg`,
 *   below it a tablet's own buttons set it) the volume: a
 *   band with the title, the cover and About on the left, the lyrics in a
 *   panel as tall beside them (the description there instead for a track
 *   without lyrics; with neither, one centred column); text left-aligned,
 *   as everywhere else in the app.
 * - phones, normal view: one column, cover, info, waveform and controls, then
 *   the track's description when it has one. The lyrics are not under the
 *   controls: there they could never fill the screen, and their auto-scroll
 *   would move the whole view. No volume control: the phone's own buttons
 *   set the volume.
 * - phones, lyrics view: the "Lyrics" button (shown when the track has
 *   lyrics) swaps the column for a small cover and title on top,
 *   the lyrics filling the screen in their own scrolling box and one size
 *   bigger, and the waveform with previous / play / next at the bottom, so
 *   the controls stay at hand. The choice is remembered on the device; a
 *   track without lyrics simply shows the normal view. While the lyrics view
 *   shows and the music plays, the screen stays on (Screen Wake Lock), so
 *   the phone does not dim and lock while someone follows the words.
 *
 * Shared (`shared`): no "Edit track", no hint to add lyrics to a track
 * without any (LyricsView's `shared`), and the genre comes with the shared
 * track itself (the genre list is the signed-in owner's: asking for it would
 * only fail). Up next, shuffle and repeat already hide themselves outside
 * library playback (`queueEditable`). Embedded in a page (`embedded`), there
 * is no top bar: nothing to collapse, close or edit, and a bar holding only
 * Lyrics and Cast left them floating over the cover. Cast sits at the end of
 * the title's row on phones, in the controls bar from `md`, and before it the
 * link to pass on, for a friend who may (ShareButton). A page holds one
 * track, so it gets a named Play instead of the transport buttons (previous
 * and next have nowhere to go, stop only does what a click on the waveform
 * does), and on phones a named Lyrics beside it, in the same place in both
 * views, lit in the lyrics view and pressed again to go back; the page's
 * `track` is shown until the player holds it. Music the player already held
 * (a friend's playlist) goes on until that Play, which starts the page's
 * track instead: the page never takes the player over by being opened.
 */
const props = withDefaults(defineProps<{
  /** A share page's visitor (see the file comment). */
  shared?: boolean
  /** A page's own content rather than a view over the page (see the file comment). */
  embedded?: boolean
  /** The view is on screen: the waveform is drawn and the screen kept on only then. */
  active?: boolean
  /** The page's track, shown until the player holds it (a share page, before its track is cued). */
  track?: SharedTrack | null
  /** Prefix of the test marks: `player` (the full-screen view), `shared` (a shared track's page). */
  testid?: string
}>(), { shared: false, embedded: false, active: true, track: null, testid: 'player' })

/** The top bar's chevron (the full-screen view: it collapses). */
const emit = defineEmits<{ collapse: [] }>()

// The view only shows the store's state and calls its commands.
const player = usePlayerStore()
// The owner's genre names, for the meta line. Not on share pages: the list
// needs a signed-in user (the request would answer 401), and shared tracks
// carry their genre's name instead.
const genres = props.shared ? null : useGenres()

/** The phones' normal layout's scrolling column: the full-screen view's pull-down starts only at its top. */
const scroller = ref<HTMLElement | null>(null)
defineExpose({ scroller })

/** Below `md` (48rem = 768px): the one-column phone layouts. */
const isPhone = useMediaQuery('(width < 48rem)')

/** The page's track while the player does not hold it yet (shown as is, nothing playing). */
const own = computed(() => (props.track && player.current?.id !== props.track.id ? props.track : null))
/** The full data shown: the page's track until the player holds it, then the loaded track. */
const current = computed(() => own.value ?? player.current)
/** What the view names (the queued summary while the full data loads). */
const shown = computed(() => own.value ?? player.displayTrack)
/** The page's track, when the friend it was sent to may pass on its link. */
const shareable = computed(() => (props.embedded && props.track?.canShare ? props.track : null))
/** Position and length: the page's track is at its start until loaded. */
const currentTime = computed(() => (own.value ? 0 : player.currentTime))
const duration = computed(() => (own.value ? own.value.durationSeconds ?? 0 : player.duration))
/** The waveform: drawn for the loaded track while the view is on screen (it follows the player). */
const waveform = computed(() => !own.value && !!player.current && props.active)

/** The track has lyrics to show (synced or plain): the Lyrics button appears. */
const hasLyrics = computed(() => !!(current.value?.lyricsSynced?.length || current.value?.lyrics?.trim()))
/** Phones: the lyrics view was chosen, remembered on this device like the volume. */
const lyricsChosen = useLocalStorage(STORAGE_KEYS.lyricsView, false)
/** The phones' lyrics view is showing: chosen, on a phone, for a track that has lyrics. */
const lyricsView = computed(() => isPhone.value && hasLyrics.value && lyricsChosen.value)
/**
 * The player holds other music than the page's track: Play starts the page's track instead of
 * pausing it. Not while the page's track is the one loading (it is in the queue already).
 */
const otherMusic = computed(() => !!own.value && player.displayTrack?.id !== own.value.id)
/** A page's named Play (see the file comment), spinning while the track loads or waits for data. */
const playButton = computed(() => ({
  'icon': player.isPlaying && !otherMusic.value ? 'i-lucide-pause' : 'i-lucide-play',
  'label': player.isPlaying && !otherMusic.value ? 'Pause' : 'Play',
  'loading': !otherMusic.value && (player.status === 'loading' || player.buffering),
  'aria-keyshortcuts': ariaShortcut('toggle-play'),
  'data-testid': 'player-toggle',
}))
/** A page's named Lyrics, a toggle: gold while the lyrics view shows. */
const lyricsButton = computed(() => ({
  'icon': 'i-lucide-mic-vocal',
  'label': 'Lyrics',
  'color': lyricsView.value ? 'primary' as const : 'neutral' as const,
  'variant': lyricsView.value ? 'outline' as const : 'subtle' as const,
  'aria-pressed': lyricsView.value,
  'data-testid': 'player-lyrics-toggle',
}))
/**
 * The track's description ('' when there is none): under the controls in the phones' normal
 * view; from `md`, under the cover, or in the right panel when the track has no lyrics.
 */
const description = computed(() => current.value?.description?.trim() ?? '')
/**
 * "Album · Year · Genre" line (only the parts that are set; the genre is the
 * most specific name, the subgenre when set; a shared track names it itself).
 */
const meta = computed(() => {
  const t = current.value
  if (!t) return ''
  const genre = 'genre' in t && t.genre ? t.genre : (genres && 'genreId' in t ? genres.trackGenreLabel(t) : null)
  return joinParts([t.album, t.year, genre ?? null])
})

// Reading along means not touching the phone: the screen stays on while the lyrics view
// shows and the music plays; paused, or back on the cover, it behaves as usual again.
useScreenWakeLock(() => props.active && lyricsView.value && player.isPlaying)

/** A page's Play: the page's track from its start while other music plays, otherwise play / pause. */
function togglePlay() {
  if (otherMusic.value) void player.playShared(own.value!)
  else void player.togglePlay()
}

/** Seeks, only in the loaded track (a line of the page's own track before it is loaded does nothing). */
function seek(seconds: number) {
  if (!own.value) player.seek(seconds)
}
</script>

<template>
  <!--
    The full-screen view fills its dialog; a page's view is as tall as the window under the
    page's header (3.5rem and its 1px border) where its layout scrolls inside (from `md`, and the
    phones' lyrics view), and as tall as its content otherwise, the page scrolling.
  -->
  <div
    class="flex flex-col"
    :class="embedded ? (isPhone && !lyricsView ? '' : 'h-[calc(100dvh-3.5rem-1px)]') : 'min-h-0 flex-1'"
  >
    <!-- Top bar: collapse, title, Lyrics (phones), Cast, Up next, edit and close (none on a page) -->
    <header
      v-if="!embedded"
      class="flex items-center justify-between gap-2 px-4 pt-[max(env(safe-area-inset-top),1rem)] pb-2"
    >
      <IconButton
        icon="i-lucide-chevron-down"
        color="neutral"
        variant="ghost"
        label="Collapse player"
        :aria-keyshortcuts="ariaShortcut('full-screen')"
        @click="emit('collapse')"
      />
      <span class="text-xs font-medium uppercase tracking-widest text-muted">Now playing</span>
      <div class="flex items-center">
        <!-- Phones: lyrics view on / off (only when the track has lyrics; the wider layouts always show them) -->
        <IconButton
          v-if="isPhone && hasLyrics"
          icon="i-lucide-mic-vocal"
          :color="lyricsView ? 'primary' : 'neutral'"
          variant="ghost"
          :label="lyricsView ? 'Hide lyrics' : 'Show lyrics'"
          :aria-pressed="lyricsView"
          data-testid="player-lyrics-toggle"
          @click="lyricsChosen = !lyricsChosen"
        />
        <!-- Cast to a TV or speaker (the phones' way to reach it: their player bar has no room) -->
        <PlayerCastButton />
        <!-- The queue panel opens on top of this view (also the way to reach it on phones). -->
        <IconButton
          v-if="player.queueEditable"
          icon="i-lucide-list-music"
          color="neutral"
          variant="ghost"
          label="Up next"
          @click="player.setQueueOpen(true)"
        />
        <!-- The owner's editor: never for a share page's visitors -->
        <IconButton
          v-if="player.current && !shared"
          :to="`/tracks/${player.current.id}/edit`"
          icon="i-lucide-pencil"
          color="neutral"
          variant="ghost"
          label="Edit track"
          @click="emit('collapse')"
        />
        <!--
          Stops playback and puts the player away, as the ✕ of the player bar does: on phones
          the bar has no room for one, so this is the only way to put it away.
        -->
        <IconButton
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          label="Close player"
          data-testid="player-expanded-close"
          @click="player.close()"
        />
      </div>
    </header>

    <!--
      Phones' lyrics view: small cover and title, the lyrics filling the rest in their own
      scrolling box (`min-h-0 flex-1` gives LyricsView the definite height it scrolls in, so
      auto-scroll moves the lyrics, never the view), then the waveform and the essential
      controls. The view itself does not scroll, so a pull-down starting on the title or the
      controls closes the full-screen view; the lyrics and the waveform drag by themselves
      (`data-swipe-ignore`).
    -->
    <div
      v-if="lyricsView"
      class="flex min-h-0 flex-1 flex-col gap-4 px-4 pb-6"
      :class="{ 'pt-4': embedded }"
      :data-testid="`${testid}-lyrics-view`"
    >
      <!-- Which track this is, in little room: small cover, title and composers -->
      <div class="flex min-w-0 items-center gap-3">
        <TrackCover
          :url="shown?.coverUrl"
          :title="shown?.title"
          class="size-14 shrink-0"
        />
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-bold tracking-tight">
            <TrackTitle :title="shown?.title" />
          </h2>
          <p class="truncate text-sm text-muted">
            {{ shown?.composers || '—' }}
          </p>
        </div>
        <!-- A page's share and Cast: it has no top bar -->
        <div
          v-if="embedded"
          class="-mr-2 flex shrink-0"
        >
          <ShareButton
            v-if="shareable"
            :id="shareable.id"
            kind="track"
            :title="shareable.title"
          />
          <PlayerCastButton />
        </div>
      </div>

      <!--
        The lines fade out at the box's top edge instead of being cut off, over its first 1.5rem;
        the first line starts below that fade (LyricsView's own 0.5rem plus `pt-4`, room that
        scrolls away with the lines), so it reads whole before anything scrolled. The bottom
        edge is LyricsView's own fade, which goes once the end is reached: a fixed one here
        would keep the last line dimmed for good.
      -->
      <div
        class="min-h-0 flex-1 [mask-image:linear-gradient(to_bottom,transparent,black_1.5rem)]"
        data-swipe-ignore
      >
        <!-- One view per track (key): a new track's lyrics start at the top, not where the last ones were scrolled -->
        <LyricsView
          :key="current?.id"
          :synced="current?.lyricsSynced ?? null"
          :plain="current?.lyrics ?? null"
          :glossary="current?.lyricsGlossary ?? []"
          :current-time="currentTime"
          size="large"
          :shared="shared"
          class="pt-4"
          @seek="seek"
        />
      </div>

      <!-- Progress and the essential controls (the normal view has shuffle, stop, repeat and the volume) -->
      <div data-swipe-ignore>
        <PlayerWaveform
          v-if="waveform"
          :key="player.current!.id"
          :peaks="player.current!.peaks"
          :duration="player.duration"
          :height="40"
        />
        <USkeleton
          v-else
          class="h-10 w-full"
        />
        <div class="mt-1 flex justify-between text-xs tabular-nums text-muted">
          <span>{{ formatTime(currentTime) }}</span>
          <span>{{ formatRemaining(currentTime, duration) }}</span>
        </div>
      </div>
      <!-- A page's Play, and Lyrics, lit, back to the normal view -->
      <div
        v-if="embedded"
        class="grid grid-cols-2 gap-3"
      >
        <UButton
          v-bind="playButton"
          size="xl"
          block
          @click="togglePlay"
        />
        <UButton
          v-bind="lyricsButton"
          size="xl"
          block
          @click="lyricsChosen = !lyricsChosen"
        />
      </div>
      <div
        v-else
        class="flex justify-center"
      >
        <PlayerControls
          size="xl"
          :show-stop="false"
          :show-modes="false"
        />
      </div>
    </div>

    <!--
      From `md`: the showcase (see the file comment). The columns' row takes the height between
      the top bar and the controls bar: the left column scrolls by itself, the lyrics scroll in
      their panel, and nothing is ever a pull-down there (`data-swipe-ignore`: a pull on the top
      bar still closes the full-screen view). Body and bar share max-w-6xl and their padding, so
      the bar's edges sit under the columns'.
    -->
    <div
      v-else-if="!isPhone"
      class="flex min-h-0 flex-1 flex-col"
      :data-testid="`${testid}-expanded-wide`"
    >
      <!-- The track: TrackShowcase (the side padding of the app's UContainer) -->
      <div
        class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 sm:px-6 lg:px-8"
        :class="embedded ? 'pt-6' : 'pt-2'"
        data-swipe-ignore
      >
        <TrackShowcase
          v-if="shown"
          :title="shown.title"
          :composers="shown.composers ?? null"
          :meta="meta"
          :draft="(current?.status ?? shown.status) === 'draft'"
          :cover-url="shown.coverUrl ?? null"
          :description="description || null"
          :has-lyrics="hasLyrics"
          :testid="testid"
        >
          <template #lyrics>
            <!-- One view per track (key): a new track's lyrics start at the top -->
            <LyricsView
              :key="current?.id"
              :synced="current?.lyricsSynced ?? null"
              :plain="current?.lyrics ?? null"
              :glossary="current?.lyricsGlossary ?? []"
              :current-time="currentTime"
              :shared="shared"
              @seek="seek"
            />
          </template>
        </TrackShowcase>
      </div>

      <!--
        The controls bar: controls (a page's Play), elapsed time, waveform, time left, then a page's share and Cast, and the
        volume (from `lg`: below it, a tablet, the device's own buttons set it). Below `lg` in two
        rows, the waveform and its times the whole width on top: in one row, on a 820px tablet
        the six controls would leave it little room (a page's Play alone leaves plenty).
      -->
      <div
        class="border-t border-default"
        data-swipe-ignore
        :data-testid="`${testid}-expanded-bar`"
      >
        <!-- The padding outside the max width, as around the showcase: the bar's edges sit under the columns' -->
        <div class="px-4 sm:px-6 lg:px-8">
          <div
            class="mx-auto flex max-w-6xl items-center gap-x-4 gap-y-2"
            :class="embedded ? 'h-18' : 'flex-wrap py-3 lg:h-18 lg:flex-nowrap lg:py-0'"
          >
            <UButton
              v-if="embedded"
              v-bind="playButton"
              size="lg"
              class="shrink-0"
              @click="togglePlay"
            />
            <PlayerControls
              v-else
              size="lg"
              class="shrink-0"
            />
            <div
              class="flex min-w-0 items-center gap-4"
              :class="embedded ? 'flex-1' : 'order-first w-full lg:order-none lg:w-auto lg:flex-1'"
            >
              <span class="w-10 shrink-0 text-right text-xs tabular-nums text-muted">{{ formatTime(currentTime) }}</span>
              <div class="min-w-0 flex-1">
                <PlayerWaveform
                  v-if="waveform"
                  :key="player.current!.id"
                  :peaks="player.current!.peaks"
                  :duration="player.duration"
                  :height="40"
                />
                <USkeleton
                  v-else
                  class="h-10 w-full"
                />
                <p
                  v-if="player.status === 'error'"
                  class="truncate text-xs text-error"
                >
                  {{ player.error }}
                </p>
              </div>
              <span class="w-12 shrink-0 text-xs tabular-nums text-muted">{{ formatRemaining(currentTime, duration) }}</span>
            </div>
            <div class="ml-auto flex shrink-0 items-center gap-2">
              <ShareButton
                v-if="shareable"
                :id="shareable.id"
                kind="track"
                :title="shareable.title"
              />
              <PlayerCastButton v-if="embedded" />
              <PlayerVolume class="hidden lg:flex" />
            </div>
          </div>
        </div>
      </div>
    </div>

    <!--
      Phones' normal layout, whenever the lyrics view above is not showing: one column, scrolling
      by itself in the full-screen view (the pull-down starts only at its top; `overscroll-y-contain`
      keeps a pull at the top from reaching the browser's pull to refresh), with the page on a
      share page. `grid-cols-1` matters: without an explicit column, the column grows to the width
      of the longest unbroken text (a long title, which only truncates inside a column of fixed
      width) and the whole view would spill off the right edge.
    -->
    <div
      v-else
      ref="scroller"
      class="grid grid-cols-1 gap-6 px-4 pb-6"
      :class="embedded ? 'pt-4' : 'min-h-0 flex-1 overflow-y-auto overscroll-y-contain'"
    >
      <!--
        Cover, info, waveform, controls. The cover follows the screen's height (23rem: everything
        else, with the top bar and the bottom padding), so on a short screen (375×667, or less
        with the browser's bars) play, previous and next stay in the first screen instead of
        under its bottom edge; the title and waveform keep the full width. The height is `svh`, the
        screen with the browser's bars shown, not `dvh`: on a share page the page itself scrolls,
        the address bar hides as it does, and a cover following `dvh` grew under the finger.
      -->
      <section class="mx-auto flex w-full max-w-md flex-col justify-center gap-5">
        <TrackCover
          :url="shown?.coverUrl"
          :title="shown?.title"
          rounded="rounded-xl"
          class="mx-auto w-full max-w-[max(8rem,calc(100svh-23rem))] shadow-2xl shadow-black/40"
        />

        <div class="flex items-start gap-2">
          <div class="min-w-0 flex-1">
            <h2
              class="text-2xl font-bold tracking-tight"
              :data-testid="embedded ? `${testid}-title` : undefined"
            >
              <TrackTitle :title="shown?.title" />
            </h2>
            <p class="truncate text-muted">
              {{ shown?.composers || '—' }}
            </p>
            <p
              v-if="meta"
              class="truncate text-sm text-dimmed"
            >
              {{ meta }}
            </p>
          </div>
          <!-- A page's share and Cast, at the end of the title's row: it has no top bar -->
          <div
            v-if="embedded"
            class="-mr-2 flex shrink-0"
          >
            <ShareButton
              v-if="shareable"
              :id="shareable.id"
              kind="track"
              :title="shareable.title"
            />
            <PlayerCastButton />
          </div>
        </div>

        <!-- The waveform seeks by dragging: never a pull-down -->
        <div data-swipe-ignore>
          <PlayerWaveform
            v-if="waveform"
            :key="player.current!.id"
            :peaks="player.current!.peaks"
            :duration="player.duration"
            :height="64"
          />
          <USkeleton
            v-else
            class="h-16 w-full"
          />
          <div class="mt-1 flex justify-between text-xs tabular-nums text-muted">
            <span>{{ formatTime(currentTime) }}</span>
            <span>{{ formatRemaining(currentTime, duration) }}</span>
          </div>
        </div>

        <p
          v-if="player.status === 'error'"
          class="text-sm text-error"
        >
          {{ player.error }}
        </p>

        <!-- The controls on their own row, no volume (see the file comment); a page's Play and Lyrics -->
        <div
          v-if="embedded"
          class="grid gap-3"
          :class="hasLyrics ? 'grid-cols-2' : 'grid-cols-1'"
        >
          <UButton
            v-bind="playButton"
            size="xl"
            block
            @click="togglePlay"
          />
          <UButton
            v-if="hasLyrics"
            v-bind="lyricsButton"
            size="xl"
            block
            @click="lyricsChosen = !lyricsChosen"
          />
        </div>
        <div
          v-else
          class="flex justify-center"
        >
          <PlayerControls size="xl" />
        </div>
      </section>

      <!-- The description under the controls (the lyrics have their own view, see the top bar) -->
      <section
        v-if="description"
        class="mx-auto w-full max-w-md"
        :data-testid="`${testid}-description`"
      >
        <h3 class="text-xs font-semibold uppercase tracking-widest text-muted">
          About this track
        </h3>
        <p class="mt-2 whitespace-pre-line text-default">
          {{ description }}
        </p>
      </section>
    </div>
  </div>
</template>
