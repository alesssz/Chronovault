<script setup lang="ts">
import type { SyncedLyricLine } from '~~/shared/types/track'
import { findActiveLineIndex, isSectionHeader } from '~~/shared/utils/lyrics'

/**
 * Shows the lyrics: synced (active line highlighted, auto-scroll, click to
 * seek) or plain text. Both keep the section headers ([Intro], [Verse 1]…).
 *
 * It scrolls inside its own box, which takes the height its parent gives
 * it (`h-full`): the parent must have a definite height, or the box grows
 * with the text and has nothing to scroll. Auto-scroll moves that box only,
 * never the page around it: on a shared track's page the box sits in the
 * page's flow, and a visitor scrolling up to Play must not be pulled back to
 * the lyrics at every new line.
 *
 * `size="large"`: one step bigger, for the phones' lyrics view of the
 * full-screen player, where the lyrics have the whole screen to themselves.
 *
 * It has no side padding of its own: a framed panel around it gives it to
 * the box itself (`*:px-…` on the panel, TrackShowcase), so a scrollbar runs
 * along the panel's border instead of sitting inside the panel's padding.
 *
 * While there is more to scroll below, the box's bottom edge fades out: a
 * box ending on a cut line (or a lone section header) gives no hint that it
 * scrolls. Gone once the end is reached, so the last line reads whole.
 *
 * `shared`: on a share page's full-screen view, a track without lyrics shows
 * "No lyrics" alone: the hint to add some is for the owner, who alone can.
 */
const props = withDefaults(defineProps<{
  synced: SyncedLyricLine[] | null
  plain: string | null
  currentTime: number
  /** Text size: 'default' (beside the cover) or 'large' (lyrics on their own). */
  size?: 'default' | 'large'
  /** Shown to a share page's visitor: no hint to add lyrics, which only the owner can do. */
  shared?: boolean
}>(), { size: 'default', shared: false })

// A line was clicked: jump to its time.
const emit = defineEmits<{ seek: [seconds: number] }>()

/** The scrolling box. */
const container = ref<HTMLElement | null>(null)
/** The plain text inside it (the synced lines are `listEl`, below): its size changes what is left to scroll. */
const content = ref<HTMLElement | null>(null)

/** More of the lyrics below the box's bottom edge: the edge fades out. */
const moreBelow = ref(false)
/** Measures what is left to scroll (on scroll, and when the box or the lines change size). */
function measure() {
  const box = container.value
  moreBelow.value = !!box && box.scrollTop + box.clientHeight < box.scrollHeight - 1
}

/**
 * The list of synced lines: the active one is found by its place in it, to
 * scroll it into view. Not v-for refs: Vue does not keep that array in list
 * order. When another track's lyrics replace these (the full-screen player
 * moving on), it can hold their lines in reverse, and the box would scroll
 * to the mirror line of the one sung.
 */
const listEl = ref<HTMLOListElement | null>(null)

useResizeObserver(container, measure)
useResizeObserver(content, measure)
useResizeObserver(listEl, measure)

/** Synced lyrics win over plain lyrics when both exist. */
const hasSynced = computed(() => !!props.synced?.length)
/** Line currently sung (-1 before the first one). */
const activeIndex = computed(() => (hasSynced.value ? findActiveLineIndex(props.synced!, props.currentTime) : -1))

/**
 * A synced line's colour: the one sung stands out, those sung before are
 * muted, those to come dimmed. Dimmed only on the dark theme: on the light
 * one it is pale grey on near-white, below what text needs, so the lines to
 * come are muted there. Before the first line (a share page before Play, an
 * intro) every line is readable text: all dimmed, a visitor reading the
 * lyrics would get the whole of them in pale grey.
 */
function lineClass(i: number): string {
  if (i === activeIndex.value) return 'text-highlighted'
  if (activeIndex.value < 0) return 'text-toned hover:text-highlighted'
  if (i < activeIndex.value) return 'text-muted'
  return 'text-muted hover:text-toned dark:text-dimmed dark:hover:text-muted'
}

/** Plain lyrics split in lines, with [Section] lines marked as headers. */
const plainLines = computed(() =>
  (props.plain ?? '').split(/\r?\n/).map(text => ({
    text,
    section: isSectionHeader(text),
  })),
)

// When the user scrolls manually, auto-scroll pauses for a few seconds.
const userScrolledAt = ref(0)
/** Auto-scroll pauses this long (ms) after the user scrolls by hand. */
const AUTO_SCROLL_PAUSE = 4000

/** Text size of the synced lines. */
const syncedSize = computed(() => ({ large: 'text-2xl sm:text-3xl', default: 'text-xl sm:text-2xl' })[props.size])
/** Text size of plain lyrics. */
const plainSize = computed(() => ({ large: 'text-xl', default: 'text-lg' })[props.size])

/** Wheel or touch scrolling: remember when, to pause auto-scroll. */
function onUserScroll() {
  userScrolledAt.value = Date.now()
}

// Keep the active line in the middle of the box (unless the user is scrolling).
watch(activeIndex, (index) => {
  if (index < 0 || Date.now() - userScrolledAt.value < AUTO_SCROLL_PAUSE) return
  // The active line (its <li>, at the same place as in `synced`) and the box it scrolls in.
  const line = listEl.value?.children[index] as HTMLElement | undefined
  const box = container.value
  if (!line || !box) return
  // The box's own scroll only: scrollIntoView would also scroll every scrollable ancestor, the
  // page included. Where the line sits inside the box's content, minus half the box's height.
  const offset = line.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
  box.scrollTo({ top: offset - (box.clientHeight - line.clientHeight) / 2, behavior: 'smooth' })
})
</script>

<template>
  <!-- The scrolling box. Its side padding comes from its panel (`*:px-…`). -->
  <div
    ref="container"
    class="h-full overflow-y-auto overscroll-contain"
    :class="{ '[mask-image:linear-gradient(to_bottom,black_calc(100%-3rem),transparent)]': moreBelow }"
    :data-more-below="moreBelow || undefined"
    @wheel.passive="onUserScroll"
    @touchmove.passive="onUserScroll"
    @scroll.passive="measure"
  >
    <!--
      Lyrics start at the top and end with the last line: no room after it for the last lines to
      reach the middle as well (the scroll ends, and they are sung lower in the box), which left
      half a box of nothing at the end of every song.
    -->
    <ol
      v-if="hasSynced"
      ref="listEl"
      class="space-y-3 pt-2 pb-4 font-semibold leading-snug"
      :class="syncedSize"
      data-testid="lyrics-synced"
    >
      <li
        v-for="(line, i) in synced!"
        :key="`${line.time}-${i}`"
        :class="{ 'pt-6 first:pt-0': line.section }"
      >
        <p
          v-if="line.section"
          class="text-sm font-semibold uppercase tracking-widest text-primary"
          data-testid="lyrics-section"
        >
          {{ line.text.trim().slice(1, -1) }}
        </p>
        <button
          v-else
          type="button"
          class="cursor-pointer transition-colors duration-300"
          :class="['text-left', lineClass(i)]"
          :aria-current="i === activeIndex ? 'true' : undefined"
          @click="emit('seek', line.time)"
        >
          {{ line.text || '♪' }}
        </button>
      </li>
    </ol>

    <!-- Not synced: the plain text, section headers as titles -->
    <div
      v-else-if="plain"
      ref="content"
      class="space-y-1 py-4 leading-relaxed"
      :class="plainSize"
    >
      <p
        v-for="(line, i) in plainLines"
        :key="i"
        :class="line.section ? 'pt-4 first:pt-0 text-sm font-semibold uppercase tracking-wide text-primary' : 'min-h-[1lh] text-default'"
      >
        {{ line.section ? line.text.trim().slice(1, -1) : line.text }}
      </p>
    </div>

    <!-- No lyrics at all (the hint to add some is for the owner only) -->
    <UEmpty
      v-else
      icon="i-lucide-mic-off"
      title="No lyrics"
      :description="shared ? undefined : 'Add lyrics from the track\'s edit page.'"
      class="h-full"
    />
  </div>
</template>
