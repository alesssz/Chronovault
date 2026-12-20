<script setup lang="ts">
import type { LibrarySummary } from '~~/shared/types/friend'
import { LISTENER_HOME } from '~/lib/account'
import { monthYear, timeAgo } from '~/lib/relative-time'
import { VISIBILITY_INFO } from '~/utils/visibility'
import { accountApi } from '~/services/api'

/**
 * The profile, opened by Edit profile in the account's menu, in the layout
 * of the account's role.
 *
 * An owner has two views, switched at the top:
 * - **You:** the profile (ProfileHero: cover, picture, name, tagline, bio)
 *   with what only they see, the library's numbers; then, side by side and
 *   of one height, the last uploads (to play) and the account (email, how it
 *   signs in, password, member since). Edit profile and the camera open the
 *   editor (ProfileEditDialog).
 * - **As a friend:** the same profile without the numbers, which is all a
 *   friend sees, and where they see it: on their invitation
 *   (InvitationGreeting, the invitation page's own) and over what is shared
 *   with them.
 * A listener sees their own profile (Google's name and picture: an owner
 * names them), their account and who invited them.
 */
definePageMeta({ layout: false })
usePageTitle('Profile')

const user = useSupabaseUser()
// Read by the role middleware before the page opens.
const { account } = useAccount()
const owner = computed(() => account.value?.role !== 'listener')
const signOut = useSignOut()
const player = usePlayerStore()

/** The owner's view: their own, or a friend's. */
const view = ref<'you' | 'friend'>('you')
const views = [
  { label: 'You', value: 'you', icon: 'i-lucide-user-round' },
  { label: 'As a friend', value: 'friend', icon: 'i-lucide-eye' },
]
/** Edit profile is open. */
const editing = ref(false)

/** How the account signs in, as Supabase lists its identities ("email" is the password). */
const providers = computed(() => (user.value?.app_metadata?.providers as string[] | undefined) ?? [])

// --- The owner's library -------------------------------------------------------------------
const { data: library, status: libraryStatus } = useAsyncData('profile-library', () => (owner.value ? accountApi.library() : Promise.resolve(null)), {
  default: (): LibrarySummary | null => null,
})
const librarySettled = useSettled(libraryStatus)
/** The library's first answer is still to come: its numbers and last uploads show placeholders. */
const libraryLoading = computed(() => owner.value && !librarySettled.value)
/** The numbers only the owner sees. */
const stats = computed(() => {
  const summary = library.value
  if (!owner.value || !summary) return []
  return [
    pluralize(summary.tracks, 'track'),
    pluralize(summary.playlists, 'playlist'),
    pluralize(summary.groups, 'group of versions', 'groups of versions'),
    pluralize(summary.friends, 'friend'),
  ]
})
const latest = computed(() => library.value?.latest ?? [])

// --- The friend's view ---------------------------------------------------------------------
// A friend's name for the invitation's preview: one of the owner's, or an example.
const { friends } = useFriends()
const exampleFriend = computed(() => friends.value[0]?.name ?? 'Marco')

/** Card parts that keep both cards of a row one height, their rows spread over it. */
const fill = { root: 'flex flex-col', body: 'flex flex-1 flex-col' }
</script>

<template>
  <NuxtLayout :name="owner ? 'default' : 'listener'">
    <UContainer class="max-w-4xl py-6 sm:py-8">
      <h1 class="sr-only">
        Profile
      </h1>
      <!-- Back to where the account starts, and the owner's two views across the rest of the row, half each -->
      <div class="mb-4 flex items-center justify-between gap-3">
        <IconButton
          icon="i-lucide-arrow-left"
          color="neutral"
          variant="ghost"
          :label="owner ? 'Back to library' : 'Back to Shared with me'"
          :to="owner ? '/' : LISTENER_HOME"
        />
        <UTabs
          v-if="owner"
          v-model="view"
          :items="views"
          :content="false"
          variant="pill"
          size="sm"
          class="flex-1"
          :ui="{ trigger: 'basis-0' }"
          aria-label="Profile view"
        />
      </div>

      <div
        v-if="account"
        class="flex flex-col gap-4"
      >
        <!-- As a friend: what they see, and where -->
        <template v-if="owner && view === 'friend'">
          <UAlert
            color="info"
            variant="subtle"
            icon="i-lucide-eye"
            title="Preview: what a friend sees of you"
            description="Only your name, photo, tagline and bio."
            data-testid="profile-preview"
          />
          <ProfileHero :person="account" />
          <div class="grid items-stretch gap-4 md:grid-cols-2">
            <UCard :ui="fill">
              <template #header>
                <h2 class="text-xs font-medium tracking-wider text-muted uppercase">
                  On their invitation
                </h2>
              </template>
              <div class="flex flex-1 flex-col justify-center">
                <InvitationGreeting
                  :friend-name="exampleFriend"
                  :owner="account"
                  as="h3"
                />
              </div>
            </UCard>
            <UCard :ui="fill">
              <template #header>
                <h2 class="text-xs font-medium tracking-wider text-muted uppercase">
                  Over what you share with them
                </h2>
              </template>
              <div class="flex flex-1 flex-col justify-center gap-3">
                <div class="flex items-center gap-3">
                  <PersonAvatar
                    :picture-url="account.pictureUrl"
                    :name="account.name"
                    size="lg"
                  />
                  <div class="min-w-0">
                    <p class="truncate font-medium">
                      From {{ account.name }}
                    </p>
                    <p
                      v-if="account.tagline"
                      class="truncate text-sm text-muted"
                    >
                      {{ account.tagline }}
                    </p>
                  </div>
                </div>
                <p class="text-sm text-muted">
                  What you send a friend is listed under your name and photo, on their Shared with me.
                </p>
              </div>
            </UCard>
          </div>
        </template>

        <!-- The account's own view -->
        <template v-else>
          <ProfileHero
            :person="account"
            :editable="owner"
            :stats="stats"
            :stats-loading="libraryLoading"
            @edit="editing = true"
          />
          <div class="grid items-stretch gap-4 md:grid-cols-2">
            <!-- Owner: the last uploads, to play -->
            <UCard
              v-if="owner"
              :ui="fill"
            >
              <template #header>
                <div class="flex items-center gap-2">
                  <h2 class="font-semibold">
                    Latest uploads
                  </h2>
                  <UBadge
                    label="only you"
                    color="neutral"
                    variant="soft"
                    size="sm"
                  />
                  <UButton
                    to="/"
                    label="Library"
                    trailing-icon="i-lucide-chevron-right"
                    variant="link"
                    class="ml-auto p-0"
                  />
                </div>
              </template>
              <SkeletonRows
                v-if="libraryLoading"
                label="Loading your latest uploads"
                :rows="3"
                picture="size-10"
                row-class="py-2"
              />
              <!-- From the top: with one or two tracks, the rest of the card's height stays below them -->
              <ul
                v-else-if="latest.length"
                class="flex flex-col divide-y divide-default"
                aria-label="Latest uploads"
              >
                <li
                  v-for="track in latest"
                  :key="track.id"
                  class="flex items-center gap-3 py-2"
                >
                  <TrackCover
                    :url="track.coverUrl"
                    :title="track.title"
                    class="size-10 shrink-0"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate font-medium">
                      {{ track.title }}
                    </p>
                    <p class="truncate text-xs text-muted">
                      {{ timeAgo(track.createdAt) }} · {{ track.status === 'draft' ? 'Draft' : 'Final' }} · {{ VISIBILITY_INFO[track.visibility].label }}
                    </p>
                  </div>
                  <IconButton
                    icon="i-lucide-play"
                    color="neutral"
                    variant="ghost"
                    :label="`Play ${track.title}`"
                    @click="player.playTrack(track, latest)"
                  />
                </li>
              </ul>
              <div
                v-else
                class="flex flex-1 flex-col items-start justify-center gap-2 text-sm text-muted"
              >
                Nothing uploaded yet.
                <UButton
                  to="/tracks/new"
                  label="Upload tracks"
                  icon="i-lucide-upload"
                  size="sm"
                />
              </div>
            </UCard>

            <!-- The account: only its owner sees it -->
            <UCard :ui="fill">
              <template #header>
                <div class="flex items-center gap-2">
                  <h2 class="font-semibold">
                    Account
                  </h2>
                  <UBadge
                    label="only you"
                    color="neutral"
                    variant="soft"
                    size="sm"
                  />
                </div>
              </template>
              <dl class="flex flex-1 flex-col justify-between divide-y divide-default text-sm">
                <div class="flex flex-1 items-center gap-3 py-2">
                  <dt class="w-28 shrink-0 text-muted">
                    Email
                  </dt>
                  <dd
                    class="min-w-0 truncate"
                    :title="user?.email"
                  >
                    {{ user?.email }}
                  </dd>
                </div>
                <div class="flex flex-1 items-center gap-3 py-2">
                  <dt class="w-28 shrink-0 text-muted">
                    Signs in with
                  </dt>
                  <dd class="flex flex-wrap gap-1.5">
                    <UBadge
                      v-if="providers.includes('google')"
                      label="Google"
                      icon="i-logos-google-icon"
                      color="neutral"
                      variant="soft"
                    />
                    <UBadge
                      v-if="providers.includes('email')"
                      label="Password"
                      icon="i-lucide-key-round"
                      color="neutral"
                      variant="soft"
                    />
                  </dd>
                </div>
                <div
                  v-if="providers.includes('email')"
                  class="flex flex-1 items-center gap-3 py-2"
                >
                  <dt class="w-28 shrink-0 text-muted">
                    Password
                  </dt>
                  <dd class="text-muted">
                    ••••••••
                  </dd>
                  <UButton
                    to="/reset-password"
                    label="Change"
                    trailing-icon="i-lucide-chevron-right"
                    variant="link"
                    class="ml-auto p-0"
                  />
                </div>
                <div
                  v-if="account.memberSince"
                  class="flex flex-1 items-center gap-3 py-2"
                >
                  <dt class="w-28 shrink-0 text-muted">
                    Member since
                  </dt>
                  <dd data-testid="profile-member-since">
                    {{ monthYear(account.memberSince) }}
                  </dd>
                </div>
              </dl>
            </UCard>

            <!-- Listener: the owners whose invitation they accepted -->
            <UCard
              v-if="!owner"
              :ui="fill"
            >
              <template #header>
                <h2 class="font-semibold">
                  Invited by
                </h2>
              </template>
              <p
                v-if="!account.friendships.length"
                class="text-sm text-muted"
              >
                No invitation yet: a friend who shares music with you sends you a link.
              </p>
              <ul
                v-else
                class="flex flex-col divide-y divide-default"
                aria-label="Invited by"
              >
                <li
                  v-for="friendship in account.friendships"
                  :key="friendship.owner.name + friendship.name"
                  class="flex items-center gap-3 py-2"
                >
                  <PersonAvatar
                    :picture-url="friendship.owner.pictureUrl"
                    :name="friendship.owner.name"
                  />
                  <div class="min-w-0 flex-1">
                    <p class="truncate">
                      {{ friendship.owner.name }}
                    </p>
                    <p
                      v-if="friendship.owner.tagline"
                      class="truncate text-xs text-muted"
                    >
                      {{ friendship.owner.tagline }}
                    </p>
                  </div>
                  <UBadge
                    :label="friendship.approved ? 'Approved' : 'Waiting for approval'"
                    :color="friendship.approved ? 'success' : 'primary'"
                    variant="soft"
                    size="sm"
                  />
                </li>
              </ul>
            </UCard>
          </div>
        </template>

        <!-- Phones: Sign out within reach at the end, as in the account's menu -->
        <div class="flex justify-center md:hidden">
          <UButton
            label="Sign out"
            icon="i-lucide-log-out"
            color="error"
            variant="ghost"
            @click="signOut"
          />
        </div>
      </div>
    </UContainer>
    <ProfileEditDialog
      v-if="owner"
      v-model:open="editing"
    />
  </NuxtLayout>
</template>
