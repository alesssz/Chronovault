<script setup lang="ts">
/**
 * Shared with me: a listener's home (the role middleware sends them here
 * from every other page, `/` included). What owners sent them, under each
 * sender's picture, name and tagline, newest first; each opens on its share
 * page (/t or /p), which opens to them whatever its visibility, and one that
 * is not private has a button to pass on its link. With nothing
 * sent yet, it says where they stand: waiting for the approval of the owner
 * whose invitation they accepted, or nothing shared yet.
 *
 * The account and the items are read again whenever the app comes back to
 * the screen: the owner approves and sends while the friend is elsewhere.
 */
import type { SharedWithMeItem } from '~~/shared/types/friend'
import { listenerStatus } from '~/lib/account'
import { timeAgo } from '~/lib/relative-time'
import { groupBySender, itemDetail, itemPath } from '~/lib/shared-with-me'
import { sharedWithMeApi } from '~/services/api'

definePageMeta({ layout: 'listener' })
usePageTitle('Shared with me')

// The address the friend signed in with, which the owner sees when approving.
const user = useSupabaseUser()
const { account, refresh } = useAccount()
// What was sent; empty until read, and when reading fails (the states below say why).
const { data: items, refresh: refreshItems, status: itemsStatus } = useAsyncData('shared-with-me', () => sharedWithMeApi.list(), {
  default: (): SharedWithMeItem[] => [],
})
const settled = useSettled(itemsStatus)

/** Reads the account and the items again. */
function reload() {
  void refresh().catch(() => {})
  void refreshItems()
}
onMounted(reload)
const visibility = useDocumentVisibility()
watch(visibility, (state) => {
  if (state === 'visible') reload()
})

/** What was sent, under each sender. */
const groups = computed(() => groupBySender(items.value))
/** The rows keep a column for their share button, empty beside a private item so the dates line up. */
const shareColumn = computed(() => items.value.some(item => item.canShare))
/** Where the friend stands, once the account is read. */
const status = computed(() => (account.value ? listenerStatus(account.value) : null))
/** Who will approve them: the owner by name when there is one, as their profile names them. */
const waitingFor = computed(() => {
  const owners = account.value?.friendships.map(friendship => friendship.owner.name) ?? []
  return owners.length === 1 ? owners[0] : 'Your friend'
})
</script>

<template>
  <UContainer class="py-6 sm:py-8">
    <!-- On a phone or tablet, once: the invitation to install the app -->
    <InstallAppBanner />

    <h1 class="mb-6 text-2xl font-semibold tracking-tight">
      Shared with me
    </h1>

    <!-- What was sent, under each sender -->
    <div
      v-if="groups.length"
      class="flex flex-col gap-6"
    >
      <section
        v-for="group in groups"
        :key="group.from.name + (group.from.tagline ?? '')"
        :aria-label="`From ${group.from.name}`"
      >
        <div class="mb-3 flex items-center gap-3">
          <PersonAvatar
            :picture-url="group.from.pictureUrl"
            :name="group.from.name"
            size="lg"
          />
          <div class="min-w-0">
            <h2 class="truncate font-semibold">
              From {{ group.from.name }}
            </h2>
            <p
              v-if="group.from.tagline"
              class="truncate text-sm text-muted"
            >
              {{ group.from.tagline }}
            </p>
          </div>
        </div>
        <UCard
          variant="outline"
          :ui="{ body: 'p-0 sm:p-0' }"
        >
          <ul class="divide-y divide-default">
            <li
              v-for="item in group.items"
              :key="item.id"
              class="flex items-center"
            >
              <NuxtLink
                :to="itemPath(item)"
                class="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 transition-colors hover:bg-elevated/50 sm:px-4"
                data-testid="shared-item"
              >
                <TrackCover
                  :url="item.coverUrl"
                  :title="item.title"
                  class="size-12 shrink-0"
                />
                <div class="min-w-0 flex-1">
                  <p class="truncate font-medium">
                    {{ item.title }}
                  </p>
                  <p class="truncate text-sm text-muted">
                    {{ itemDetail(item, formatTime) }}
                  </p>
                </div>
                <span class="hidden shrink-0 text-xs text-muted sm:inline">{{ timeAgo(item.sentAt) }}</span>
              </NuxtLink>
              <div
                v-if="shareColumn"
                class="mr-2 w-8 shrink-0"
              >
                <ShareButton
                  v-if="item.canShare"
                  :id="item.itemId"
                  :kind="item.kind === 'track' ? 'track' : 'playlist'"
                  :title="item.title"
                  row
                />
              </div>
            </li>
          </ul>
        </UCard>
      </section>
    </div>

    <!-- A sender and their rows, until the first answer -->
    <div v-else-if="!settled">
      <div
        class="mb-3 flex items-center gap-3"
        aria-hidden="true"
      >
        <USkeleton class="size-9 shrink-0 rounded-full" />
        <USkeleton class="h-5 w-40" />
      </div>
      <UCard
        variant="outline"
        :ui="{ body: 'p-0 sm:p-0' }"
      >
        <SkeletonRows
          label="Loading what was shared with you"
          :rows="3"
        />
      </UCard>
    </div>

    <!-- Accepted, not approved yet: who the owner will see asking -->
    <UEmpty
      v-else-if="status === 'waiting'"
      icon="i-lucide-hourglass"
      title="Waiting for approval"
      :description="`${waitingFor} will see ${user?.email ?? 'your account'} and approve it. What they share with you will show up here.`"
      class="py-16"
      data-testid="shared-waiting"
    />
    <UEmpty
      v-else-if="status === 'empty'"
      icon="i-lucide-inbox"
      title="Nothing has been shared with you yet"
      description="When a friend shares music with you, it shows up here."
      class="py-16"
      data-testid="shared-empty"
    />
  </UContainer>
</template>
