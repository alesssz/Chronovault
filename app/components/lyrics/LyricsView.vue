<script setup lang="ts">
import type { GlossaryEntry, SyncedLyricLine } from '~~/shared/types/track'
import { glossaryMatcher } from '~~/shared/utils/glossary'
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
 *
 * `glossary`: the words in other languages and their translations. Each one
 * found in the lyrics is underlined with dots; a tap opens its translation in
 * a card under the line, a tap again closes it. On a synced line the rest of
 * the line still seeks: only the word opens the card. Every entry is listed
 * again at the end of the lyrics, for whoever does not remember which word
 * was asked about, and for the keyboard: on a synced line the word is part of
 * the line's button, not a button of its own.
 */
const props = withDefaults(defineProps<{
  synced: SyncedLyricLine[] | null
  plain: string | null
  currentTime: number
  /** Text size: 'default' (beside the cover) or 'large' (lyrics on their own). */
  size?: 'default' | 'large'
  /** Shown to a share page's visitor: no hint to add lyrics, which only the owner can do. */
  shared?: boolean
  /** Translations of the lyrics' words in other languages. */
  glossary?: GlossaryEntry[]
}>(), { size: 'default', shared: false, glossary: () => [] })

// A line was clicked: jump to its time.
const emit = defineEmits<{ seek: [seconds: number] }>()

/** The scrolling box. */
const container = ref<HTMLElement | null>(null)
/** The plain text inside it (the synced lines are `listEl`, below): its size changes what is left to scroll. */
const content = ref<HTMLOListElement | null>(null)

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

/**
 * A term in the lyrics: dotted gold underline. The padding widens what a
 * finger can hit without making the line taller, as the term is an inline
 * span. (Not a pseudo-element: the browser counts one in the synced line's
 * accessible name, with a space.)
 */
const GLOSSED = 'underline decoration-dotted decoration-2 decoration-primary underline-offset-4 py-1.5'
/** The translation card under a line. */
const GLOSS_CARD = 'mt-2 mb-1 rounded-lg border border-default bg-elevated px-3 py-2'

/** Splits a line into plain text and glossary terms. */
const segmentsOf = computed(() => glossaryMatcher(props.glossary))

/** The open translation card: under which line (its index), for which entry. */
const openGloss = ref<{ line: number, entry: number } | null>(null)

/** A term tapped: its card opens under the line, or closes when it was the one open. */
function toggleGloss(line: number, entry: number) {
  const open = openGloss.value
  openGloss.value = open?.line === line && open.entry === entry ? null : { line, entry }
  if (openGloss.value) void revealGloss()
}

/**
 * Scrolls the box until the card just opened shows whole: under a line near
 * the bottom it would open behind the faded edge, out of sight. It counts as
 * the user's own scroll: auto-scroll waits, and does not take the card away
 * while it is read.
 */
async function revealGloss() {
  await nextTick()
  const box = container.value
  const card = box?.querySelector('[data-gloss-card]')
  if (!box || !card) return
  userScrolledAt.value = Date.now()
  // The faded edge is 3rem tall (the box's mask).
  const fade = 3 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize)
  const hidden = card.getBoundingClientRect().bottom - (box.getBoundingClientRect().bottom - fade)
  if (hidden > 0) box.scrollBy({ top: hidden, behavior: 'smooth' })
}

/** A synced line clicked: on a term, its card; anywhere else, a jump to the line's time. */
function onSyncedLineClick(event: MouseEvent, index: number, line: SyncedLyricLine) {
  const term = (event.target as HTMLElement).closest<HTMLElement>('[data-gloss-entry]')
  if (term) toggleGloss(index, Number(term.dataset.glossEntry))
  else emit('seek', line.time)
}

/** The glossary's heading, which names its section (two views of the lyrics may share a page). */
const glossaryTitleId = useId()

/** The lyrics to show: the glossary at their end appears with them only. */
const hasLyrics = computed(() => hasSynced.value || !!props.plain)

/**
 * Plain lyrics as lines, [Section] lines marked as headers. Blank lines are
 * not lines: one between two verses becomes a gap above the next (`gap`), as
 * a header has; next to a header it adds nothing, the header's own gap is
 * there already. Synced lyrics have no blank lines either (the sync skips
 * them): both read the same.
 */
const plainLines = computed(() => {
  const lines: { text: string, section: boolean, gap: boolean }[] = []
  // A blank line since the last line kept.
  let blank = false
  for (const text of (props.plain ?? '').split(/\r?\n/)) {
    if (!text.trim()) {
      blank = true
      continue
    }
    const section = isSectionHeader(text)
    const previous = lines.at(-1)
    lines.push({ text, section, gap: blank && !section && !!previous && !previous.section })
    blank = false
  }
  return lines
})

// When the user scrolls manually, auto-scroll pauses for a few seconds.
const userScrolledAt = ref(0)
/** Auto-scroll pauses this long (ms) after the user scrolls by hand. */
const AUTO_SCROLL_PAUSE = 4000

/** Text size of the lines, synced or plain. */
const lineSize = computed(() => ({ large: 'text-2xl sm:text-3xl', default: 'text-xl sm:text-2xl' })[props.size])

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
      :class="lineSize"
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
          @click="onSyncedLineClick($event, i, line)"
        >
          <span v-if="!line.text">♪</span>
          <template
            v-for="(segment, s) in segmentsOf(line.text)"
            :key="s"
          >
            <span
              v-if="segment.entry !== undefined"
              :class="GLOSSED"
              :data-gloss-entry="segment.entry"
              data-testid="lyrics-glossed"
            >{{ segment.text }}</span>
            <span v-else>{{ segment.text }}</span>
          </template>
        </button>
        <LyricsGlossEntry
          v-if="openGloss?.line === i && glossary[openGloss.entry]"
          :entry="glossary[openGloss.entry]!"
          :class="GLOSS_CARD"
          role="note"
          data-gloss-card
          data-testid="lyrics-gloss-card"
        />
      </li>
    </ol>

    <!-- Not synced: the plain text, set as the synced lines are (no line sung, so no colour of its own) -->
    <ol
      v-else-if="plain"
      ref="content"
      class="space-y-3 pt-2 pb-4 font-semibold leading-snug"
      :class="lineSize"
      data-testid="lyrics-plain"
    >
      <li
        v-for="(line, i) in plainLines"
        :key="i"
        :class="{ 'pt-6 first:pt-0': line.section || line.gap }"
      >
        <p
          v-if="line.section"
          class="text-sm font-semibold uppercase tracking-widest text-primary"
        >
          {{ line.text.trim().slice(1, -1) }}
        </p>
        <p
          v-else
          class="text-toned"
        >
          <template
            v-for="(segment, s) in segmentsOf(line.text)"
            :key="s"
          >
            <!-- Not a <button>: a browser lays one out as an inline block, so a long phrase would wrap inside its own box, centred, its punctuation pushed to the next line -->
            <span
              v-if="segment.entry !== undefined"
              role="button"
              tabindex="0"
              class="cursor-pointer"
              :class="GLOSSED"
              :aria-expanded="openGloss?.line === i && openGloss.entry === segment.entry"
              data-testid="lyrics-glossed"
              @click="toggleGloss(i, segment.entry)"
              @keydown.enter.prevent="toggleGloss(i, segment.entry)"
              @keydown.space.prevent="toggleGloss(i, segment.entry)"
            >
              {{ segment.text }}
            </span>
            <span v-else>{{ segment.text }}</span>
          </template>
        </p>
        <LyricsGlossEntry
          v-if="openGloss?.line === i && glossary[openGloss.entry]"
          :entry="glossary[openGloss.entry]!"
          :class="GLOSS_CARD"
          role="note"
          data-gloss-card
          data-testid="lyrics-gloss-card"
        />
      </li>
    </ol>

    <!-- Every translation, after the lyrics -->
    <section
      v-if="hasLyrics && glossary.length"
      class="mt-6 border-t border-default pt-4 pb-4"
      :aria-labelledby="glossaryTitleId"
      data-testid="lyrics-glossary"
    >
      <h3
        :id="glossaryTitleId"
        class="mb-3 text-sm font-semibold uppercase tracking-widest text-primary"
      >
        Glossary
      </h3>
      <ul class="space-y-3">
        <li
          v-for="(entry, i) in glossary"
          :key="i"
        >
          <LyricsGlossEntry :entry="entry" />
        </li>
      </ul>
    </section>

    <!-- No lyrics at all (the hint to add some is for the owner only) -->
    <UEmpty
      v-if="!hasLyrics"
      icon="i-lucide-mic-off"
      title="No lyrics"
      :description="shared ? undefined : 'Add lyrics from the track\'s edit page.'"
      class="h-full"
    />
  </div>
</template>
