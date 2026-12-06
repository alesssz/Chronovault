<script setup lang="ts">
import { sharedApi } from '~/services/api'
import { APP_NAME } from '~~/shared/brand'

/**
 * Public page of a track shared by link ('unlisted' or 'public'): no account
 * needed. Server-rendered, so link previews (chat apps, social networks) show
 * the title and the cover. Private tracks answer like missing ones. No
 * download: a link is for listening, and only the owner downloads files.
 *
 * The page is the player: PlayerView, the full-screen player's own view, so
 * a visitor sees the track as its owner does in the full-screen view (on
 * phones cover, title, composers and details, waveform, the big Play, then
 * About, the lyrics behind the top bar's Lyrics; from `md` the showcase with
 * the lyrics beside the cover and a bar of controls), without the owner's
 * tools. So no player bar here (public layout, `playerBar: false`): the
 * track is cued, paused, when the page opens, for its waveform and length.
 *
 * The view picks its layout by the window's width, which the server cannot
 * know: it is drawn in the browser (ClientOnly), the server's HTML holding
 * the cover and the title until then.
 */
definePageMeta({ layout: 'public', playerBar: false })

// Track id from the URL (/t/:id).
const route = useRoute()
const id = String(route.params.id)
// Before any `await`: they need the component context.
const player = usePlayerStore()
// Site origin (works during SSR too): absolute URLs for the link preview tags.
const origin = useRequestURL().origin

// Private, missing or malformed links answer 404 (see useSharedItem).
// With the visitor's cookies, also during server rendering: a friend signed in reaches what was sent to them.
const requestFetch = useRequestFetch()
const { data: track, notFound } = await useSharedItem(`shared-${id}`, () => sharedApi.get(id, requestFetch))

// --- Link preview -----------------------------------------------------------------
/** "Album · Year · Genre" (only the parts that are set). */
const meta = computed(() => {
  const t = track.value
  return t ? joinParts([t.album, t.year, t.genre]) : ''
})
/** Preview text: the description, or composers and album/year/genre, or else "Listen on Chronovault". */
const previewText = computed(() => {
  const t = track.value
  if (!t) return 'This track is not available.'
  return truncate(t.description?.trim() || joinParts([t.composers, meta.value]) || `Listen on ${APP_NAME}`, 200)
})

useShareMeta({
  kind: 'track',
  id,
  origin,
  title: () => track.value?.title ?? null,
  description: () => previewText.value,
  hasImage: () => !!track.value?.coverUrl,
  isPublic: () => track.value?.visibility === 'public',
})

// --- Playback ---------------------------------------------------------------------
// The track ready (waveform and length) before the first Play.
onMounted(() => {
  if (track.value && player.current?.id !== id) void player.cueShared(track.value)
})
// Leaving the page stops the music: a shared track plays only on its own page.
onBeforeUnmount(() => player.close())
</script>

<template>
  <div>
    <div v-if="track">
      <ClientOnly>
        <PlayerView
          embedded
          shared
          :track="track"
          testid="shared"
        />
        <!-- Until the view is drawn: the cover and the title, where the phones' view has them -->
        <template #fallback>
          <div class="mx-auto flex max-w-md flex-col gap-5 px-4 pt-14">
            <TrackCover
              :url="track.coverUrl"
              :title="track.title"
              rounded="rounded-xl"
              class="mx-auto w-full max-w-[max(8rem,calc(100dvh-23rem))]"
            />
            <h1 class="text-2xl font-bold tracking-tight">
              {{ track.title }}
            </h1>
          </div>
        </template>
      </ClientOnly>
    </div>

    <!-- Private, missing or malformed link -->
    <UContainer
      v-if="!track"
      class="py-6 sm:py-10"
    >
      <ShareUnavailable
        kind="track"
        :not-found="notFound"
      />
    </UContainer>
  </div>
</template>
