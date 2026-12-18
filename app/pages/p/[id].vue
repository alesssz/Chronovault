<script setup lang="ts">
import { keepsSharedPlayback } from '~/lib/account'
import { sharedApi } from '~/services/api'

/**
 * Public page of a playlist shared by link ('unlisted' or 'public'): no
 * account needed. Lists every track (private ones included: sharing a
 * playlist shares its content). Laid out like a shared track's page
 * (ShareHeader: the cover beside the title, then Play all and Shuffle) and
 * played like the owner's playlist page: Play all, Shuffle or a row starts
 * it, and the app's player bar (public layout) appears at the bottom; its
 * full-screen view has the cover, the lyrics and the description.
 * Server-rendered for link previews.
 * A group of versions (purpose 'versions', made by "Share for feedback") is the
 * same page, introduced as versions of one song to choose from: each version
 * gets a heart to pick it, a line under the title says so while voting is
 * open, and a panel under the list shows the pick, saved, with its optional
 * name and comment, or says that voting is closed and which version was
 * chosen (useVersionVote, ShareVersionVote). Plays heard here are counted
 * by the app-wide play counter (plugins/play-counter.client.ts). A friend it
 * was sent to may pass on its link, and those of its tracks, where they work
 * for anyone (ShareButton). No download: a link is for listening, and only
 * the owner downloads files.
 */
definePageMeta({ layout: 'public' })

// Playlist id from the URL (/p/:id).
const route = useRoute()
const id = String(route.params.id)
// Before any `await`: they need the component context.
const player = usePlayerStore()
// Site origin (works during SSR too): absolute URLs for the link preview tags.
const origin = useRequestURL().origin

// Private, missing or malformed links answer 404 (see useSharedItem).
// With the visitor's cookies, also during server rendering: a friend signed in reaches what was sent to them.
const requestFetch = useRequestFetch()
const { data: playlist, notFound } = await useSharedItem(`shared-playlist-${id}`, () => sharedApi.playlist(id, requestFetch))

// --- Link preview -----------------------------------------------------------------
/** A group of versions of one song, rather than a playlist. */
const isVersions = computed(() => playlist.value?.purpose === 'versions')
/**
 * "Playlist · 12 tracks · 48:10", or "Versions · 3 versions · 9:30" for a
 * group (under the title, and the preview text without a description).
 */
const summary = computed(() => {
  const p = playlist.value
  if (!p) return ''
  return isVersions.value
    ? joinParts(['Versions', pluralize(p.tracks.length, 'version'), formatTime(p.durationSeconds)])
    : joinParts(['Playlist', pluralize(p.tracks.length, 'track'), formatTime(p.durationSeconds)])
})
/** Preview text: the description, or a summary (count and duration). */
const previewText = computed(() => {
  const p = playlist.value
  if (!p) return 'This playlist is not available.'
  return truncate(p.description?.trim() || summary.value, 200)
})
/** There is an image for the preview (custom cover or a track cover). */
const hasCover = computed(() => !!playlist.value && (!!playlist.value.coverUrl || playlist.value.mosaic.length > 0))

useShareMeta({
  kind: 'playlist',
  id,
  origin,
  title: () => playlist.value?.title ?? null,
  description: () => previewText.value,
  hasImage: () => hasCover.value,
  isPublic: () => playlist.value?.visibility === 'public',
})

// --- Playback ---------------------------------------------------------------------
/** The player is playing this playlist (and not something else). */
const isHere = computed(() => player.sourceKey === `playlist:${id}`)
/** Playing this playlist right now ("Play all" shows Pause). */
const isPlaying = computed(() => isHere.value && player.isPlaying)

// Leaving for a page without the player bar stops the music (keepsSharedPlayback): a friend
// going back to Shared with me keeps listening.
const { account } = useAccount()
onBeforeRouteLeave((to) => {
  if (!keepsSharedPlayback(account.value?.role ?? null, to.path)) player.close()
})

/** The track is the one the player is on in this playlist (highlighted row), the queue's while it loads too. */
function isActive(trackId: string) {
  return isHere.value && player.displayTrack?.id === trackId
}

/**
 * A row's click, as on the owner's playlist page: plays the playlist from that
 * track, or pauses / resumes it when it is the one the player is on
 * (playSharedPlaylist knows the queue's track, while it loads too).
 */
function playAt(index: number) {
  if (playlist.value) void player.playSharedPlaylist(playlist.value, index)
}

/**
 * "Play all": pauses / resumes this playlist, or starts it from the first
 * track. After an error it tries the same track again (play reloads it),
 * rather than starting the playlist over.
 */
function playAll() {
  if (isHere.value) void player.togglePlay()
  else playAt(0)
}

/** "Shuffle" (playlists, not groups of versions, which are for comparing): the playlist in a random order. */
function playShuffled() {
  if (playlist.value) void player.playSharedPlaylistShuffled(playlist.value)
}

// --- Sharing (the friend it was sent to) ----------------------------------------------
/**
 * The rows keep a column for their share button, empty beside a private track so the durations
 * line up. Not in a group of versions: next to the heart it would be pressed by mistake, and take
 * room from the titles that tell the versions apart.
 */
const shareColumn = computed(() => !isVersions.value && !!playlist.value?.tracks.some(track => track.canShare))

// --- Votes (groups of versions) -----------------------------------------------------
/** This browser's pick, the heart next to each version and the vote panel (groups only). */
const vote = useVersionVote(id, () => isVersions.value)

/**
 * The line under the title that asks the visitor to choose a heart: a group with versions,
 * voting open, not its owner. The vote state is per browser and loads after mount, so until
 * then (on the server and in the first client pass, which must match) "open" is read from the
 * versions: closed once one is marked final. The line is then in the server-rendered page and
 * the list does not move when the state comes in; once loaded the state decides (the owner, or
 * a vote closed meanwhile, hide it). A state that failed to load brings no hearts, so the line
 * goes too.
 */
const showVoteHint = computed(() => {
  const p = playlist.value
  if (!p || !isVersions.value || !p.tracks.length || vote.unavailable.value) return false
  return vote.state.value ? vote.canVote.value : !p.tracks.some(track => track.status === 'final')
})

/** The version is this browser's pick (filled heart). */
function isPicked(trackId: string) {
  return vote.state.value?.pick?.trackId === trackId
}
</script>

<template>
  <UContainer class="py-6 sm:py-10">
    <div
      v-if="playlist"
      class="mx-auto max-w-3xl"
      data-testid="shared-playlist"
    >
      <!--
        The header (a small cover beside the title and summary, Play all and Shuffle), the
        description, then the track list, which is what a friend opens the link for: a large cover
        would push the list (and a group's hearts) to the bottom edge of a laptop screen, and below
        the first screen on phones.
      -->
      <section class="flex min-w-0 flex-col gap-6">
        <ShareHeader
          :title="playlist.title"
          :subtitle="summary"
          title-testid="shared-playlist-title"
        >
          <template #cover>
            <PlaylistCover
              :url="playlist.coverUrl"
              :mosaic="playlist.mosaic"
              :title="playlist.title"
              rounded="rounded-lg"
              class="w-full shadow-xl shadow-black/40"
            />
          </template>
          <template #actions>
            <template v-if="playlist.tracks.length">
              <!-- As on the owner's playlist page: start it, or pause / resume it -->
              <UButton
                :icon="isPlaying ? 'i-lucide-pause' : 'i-lucide-play'"
                :label="isPlaying ? 'Pause' : 'Play all'"
                data-testid="shared-play"
                @click="playAll"
              />
              <UButton
                v-if="!isVersions"
                icon="i-lucide-shuffle"
                label="Shuffle"
                color="neutral"
                variant="subtle"
                data-testid="shared-shuffle"
                @click="playShuffled"
              />
              <!-- Phones: its icon alone, so the two beside it keep the row's width (`!`: over the header's equal shares) -->
              <ShareButton
                v-if="playlist.canShare"
                :id="playlist.id"
                kind="playlist"
                :title="playlist.title"
                named
                class="flex-none!"
              />
            </template>
          </template>
        </ShareHeader>
        <div
          v-if="playlist.description || isVersions"
          class="space-y-3"
        >
          <p
            v-if="playlist.description"
            class="whitespace-pre-line leading-relaxed"
            data-testid="shared-playlist-description"
          >
            {{ playlist.description }}
          </p>
          <!--
            A group without a note of its own: what it is. What to do is the next line's, which
            goes once voting closes; this one stays true.
          -->
          <p
            v-else-if="isVersions"
            class="leading-relaxed text-muted"
            data-testid="shared-versions-hint"
          >
            Different versions of the same song.
          </p>
          <!--
            Groups, voting open: how to vote, right under the question the group asks (its
            description). "Choose", not "tap": the page is opened on desktops too.
          -->
          <p
            v-if="showVoteHint"
            class="flex items-center gap-2 text-sm text-muted"
            data-testid="version-vote-hint"
          >
            <UIcon
              name="i-lucide-heart"
              class="size-4 shrink-0"
            />
            Listen to each version, then choose the heart next to your favourite.
          </p>
        </div>

        <!-- The tracks: click to play (or pause / resume the active one); in a group, a heart to pick one -->
        <ol
          v-if="playlist.tracks.length"
          class="divide-y divide-default rounded-xl border border-default"
          aria-label="Tracks"
        >
          <li
            v-for="(track, index) in playlist.tracks"
            :key="track.id"
            class="flex items-center"
            :class="{ 'bg-primary/5': isActive(track.id) }"
            data-testid="shared-playlist-track"
          >
            <button
              type="button"
              class="flex min-w-0 flex-1 cursor-pointer items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-elevated/50"
              :class="{ 'pr-1': shareColumn }"
              :aria-current="isActive(track.id) ? 'true' : undefined"
              @click="playAt(index)"
            >
              <span class="w-5 shrink-0 text-right text-sm tabular-nums text-dimmed">
                <UIcon
                  v-if="isActive(track.id) && player.isPlaying"
                  name="i-lucide-audio-lines"
                  class="size-4 text-primary"
                />
                <template v-else>{{ index + 1 }}</template>
              </span>
              <!--
                In a group, phones drop the cover: versions of a song mostly share it, so it tells
                them apart less than the title, which needs the room (see below). The full-screen
                view still shows the playing version's cover.
              -->
              <TrackCover
                :url="track.coverUrl"
                :title="track.title"
                class="size-10"
                :class="{ 'max-sm:hidden': isVersions }"
                data-testid="shared-track-cover"
              />
              <span class="min-w-0 flex-1">
                <!--
                  Title, "WIP" on drafts (versions to choose from). In a group the title takes up to
                  two lines: versions share the start of their title, and on phones the part that
                  tells them apart would be cut off. There, phones also drop what every row repeats:
                  the WIP badge (versions are drafts until one is chosen), the duration and the
                  cover. A visitor's heart sits beside the row and takes some of that room too.
                -->
                <span class="flex min-w-0 items-center gap-2">
                  <span
                    class="min-w-0 font-medium"
                    :class="[isVersions ? 'line-clamp-2 break-words' : 'truncate', { 'text-primary': isActive(track.id) }]"
                  >{{ track.title }}</span>
                  <UBadge
                    v-if="track.status === 'draft'"
                    label="WIP"
                    color="warning"
                    variant="subtle"
                    size="sm"
                    class="shrink-0"
                    :class="{ 'max-sm:hidden': isVersions }"
                    title="Work in progress"
                    data-testid="shared-track-wip"
                  />
                  <!-- In a group, the version the owner chose (voting is then closed) -->
                  <UBadge
                    v-else-if="isVersions"
                    label="Chosen"
                    color="success"
                    variant="subtle"
                    size="sm"
                    class="shrink-0"
                    data-testid="shared-track-chosen"
                  />
                </span>
                <span class="block truncate text-sm text-muted">{{ track.composers || '—' }}</span>
              </span>
              <span
                class="text-sm tabular-nums text-muted"
                :class="{ 'max-sm:hidden': isVersions }"
              >{{ formatTime(track.durationSeconds) }}</span>
            </button>
            <!-- A friend's link to this track alone -->
            <div
              v-if="shareColumn"
              class="mr-1 w-8 shrink-0"
            >
              <ShareButton
                v-if="track.canShare"
                :id="track.id"
                kind="track"
                :title="track.title"
                row
              />
            </div>
            <!-- Pick this version (again: take the pick back); only while voting is open, never for the owner -->
            <IconButton
              v-if="vote.canVote.value"
              icon="i-lucide-heart"
              :label="isPicked(track.id) ? `Take back your pick of ${track.title}` : `Pick ${track.title}`"
              :color="isPicked(track.id) ? 'primary' : 'neutral'"
              :variant="isPicked(track.id) ? 'solid' : 'ghost'"
              :disabled="vote.busy.value"
              class="mr-2 shrink-0"
              :aria-pressed="isPicked(track.id)"
              data-testid="version-pick"
              @click="vote.toggle(track.id)"
            />
          </li>
        </ol>

        <!-- Groups: the pick (saved) and its note, the owner's note, or the outcome -->
        <ShareVersionVote
          v-if="isVersions && playlist.tracks.length"
          :state="vote.state.value"
          :tracks="playlist.tracks"
          :busy="vote.busy.value"
          @save="vote.saveNote"
        />

        <!--
          No tracks. An explicit condition, not `v-else`: the vote panel above sits between
          it and the list, and a `v-else` would pair with the panel's `v-if` instead.
        -->
        <UEmpty
          v-if="!playlist.tracks.length"
          icon="i-lucide-list-music"
          title="This playlist is empty"
          data-testid="shared-playlist-empty"
        />
      </section>
    </div>

    <!-- Private, missing or malformed link -->
    <ShareUnavailable
      v-if="!playlist"
      kind="playlist"
      :not-found="notFound"
    />
  </UContainer>
</template>
